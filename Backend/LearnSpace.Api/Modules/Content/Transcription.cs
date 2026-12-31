using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Common.Storage;
using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Enrollments;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Content;

/// HMAC-signed, short-lived video URLs so a plain <video> tag (which cannot
/// send the JWT header) can stream with range requests. The signature covers
/// course + lecture + expiry; issuing a URL still requires JWT + enrollment.
public class VideoUrlSigner(IConfiguration config)
{
    private string Key => config["Ai:VideoSigningKey"]
        ?? throw new InvalidOperationException("Ai:VideoSigningKey is not configured.");

    public (string Query, DateTime ExpiresAt) Sign(Guid courseId, Guid lectureId)
    {
        var minutes = config.GetValue<int?>("Ai:SignedUrlMinutes") ?? 30;
        var expires = DateTime.UtcNow.AddMinutes(minutes);
        var exp = new DateTimeOffset(expires).ToUnixTimeSeconds();
        return ($"exp={exp}&sig={Compute(courseId, lectureId, exp)}", expires);
    }

    public bool Validate(Guid courseId, Guid lectureId, long exp, string? sig)
    {
        if (string.IsNullOrWhiteSpace(sig)) return false;
        if (DateTimeOffset.FromUnixTimeSeconds(exp) < DateTimeOffset.UtcNow) return false;
        var expected = Compute(courseId, lectureId, exp);
        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(sig));
    }

    private string Compute(Guid courseId, Guid lectureId, long exp)
    {
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(Key));
        var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes($"{courseId}.{lectureId}.{exp}"));
        return Convert.ToBase64String(hash).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }
}

public class TranscriptionService(
    AppDbContext db, EnrollmentService access, IStorageService storage, VideoUrlSigner signer)
{
    public async Task<TranscriptionStatusDto> StatusAsync(Guid userId, Guid courseId, Guid lectureId, CancellationToken ct = default)
    {
        var lecture = await RequireViewableLectureAsync(userId, courseId, lectureId, ct);
        var count = await db.TranscriptSegments.CountAsync(s => s.LectureId == lectureId, ct);
        return new TranscriptionStatusDto(lecture.Id, lecture.VideoStatus, lecture.TranscriptionError,
            lecture.TranscriptionAttempts, lecture.TranscriptLanguage, lecture.DurationSeconds, count,
            lecture.IndexingStatus, lecture.IndexingError);
    }

    public async Task<TranscriptDto> TranscriptAsync(Guid userId, Guid courseId, Guid lectureId, CancellationToken ct = default)
    {
        var lecture = await RequireViewableLectureAsync(userId, courseId, lectureId, ct);
        var segments = await db.TranscriptSegments.AsNoTracking()
            .Where(s => s.LectureId == lectureId).OrderBy(s => s.Index)
            .Select(s => new TranscriptSegmentDto(s.Index, s.Start, s.End, s.Text)).ToListAsync(ct);
        return new TranscriptDto(lecture.Id, lecture.VideoStatus, lecture.TranscriptionError,
            lecture.TranscriptLanguage, lecture.DurationSeconds, segments);
    }

    public async Task<TranscriptionStatusDto> RetryAsync(Guid teacherId, Guid courseId, Guid lectureId, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var lecture = await db.Lectures.SingleOrDefaultAsync(l => l.Id == lectureId && l.CourseId == courseId, ct)
            ?? throw AppException.NotFound("Lecture not found.");
        if (lecture.VideoKey is null)
            throw AppException.BadRequest("This lecture has no uploaded video to transcribe.");
        if (lecture.VideoStatus == LectureVideoStatus.Transcribing)
            throw AppException.Conflict("Transcription is already running for this lecture.");
        lecture.VideoStatus = LectureVideoStatus.Uploaded;
        lecture.TranscriptionError = null;
        lecture.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return await StatusAsync(teacherId, courseId, lectureId, ct);
    }

    public async Task<SignedVideoUrlDto> SignedVideoUrlAsync(Guid userId, Guid courseId, Guid lectureId, CancellationToken ct = default)
    {
        var lecture = await RequireViewableLectureAsync(userId, courseId, lectureId, ct);
        if (lecture.VideoKey is null)
            throw AppException.NotFound("This lecture has no uploaded video.");
        var (query, expires) = signer.Sign(courseId, lectureId);
        return new SignedVideoUrlDto($"/api/courses/{courseId}/lectures/{lectureId}/video-signed?{query}", expires);
    }

    public async Task<(Stream Content, string ContentType)> OpenSignedVideoAsync(
        Guid courseId, Guid lectureId, long exp, string? sig, CancellationToken ct = default)
    {
        if (!signer.Validate(courseId, lectureId, exp, sig))
            throw AppException.Forbidden("This video link is invalid or has expired.");
        var lecture = await db.Lectures.AsNoTracking()
            .SingleOrDefaultAsync(l => l.Id == lectureId && l.CourseId == courseId, ct)
            ?? throw AppException.NotFound("Lecture not found.");
        if (lecture.VideoKey is null)
            throw AppException.NotFound("This lecture has no uploaded video.");
        return (await storage.OpenReadAsync(lecture.VideoKey, ct),
            lecture.VideoContentType ?? UploadValidator.ContentTypeFor(lecture.VideoKey));
    }

    private async Task<Lecture> RequireViewableLectureAsync(Guid userId, Guid courseId, Guid lectureId, CancellationToken ct)
    {
        var course = await access.RequireCanViewAsync(userId, courseId, ct);
        var lecture = await db.Lectures.AsNoTracking()
            .SingleOrDefaultAsync(l => l.Id == lectureId && l.CourseId == courseId, ct)
            ?? throw AppException.NotFound("Lecture not found.");
        if (course.TeacherId != userId && lecture.Status != LectureStatus.Published)
            throw AppException.NotFound("Lecture not found.");
        return lecture;
    }
}

public record TranscribeResponse(double Duration, string? Language, List<TranscribeSegment> Segments);
public record TranscribeSegment(double Start, double End, string Text);

/// Polls for Uploaded lectures and transcribes them one at a time.
/// The Lectures table is the queue for this phase (no message broker).
/// Claim = set Transcribing + save BEFORE calling Python; on startup any
/// Transcribing lecture (crashed mid-run) goes back to Uploaded.
public class TranscriptionWorker(
    IServiceScopeFactory scopes, IHttpClientFactory httpFactory,
    IConfiguration config, ILogger<TranscriptionWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (config.GetValue<bool?>("Ai:TranscriptionEnabled") == false) return;
        await ResetStuckAsync(stoppingToken);
        var poll = TimeSpan.FromSeconds(config.GetValue<int?>("Ai:PollSeconds") ?? 5);
        while (!stoppingToken.IsCancellationRequested)
        {
            bool worked;
            try { worked = await ProcessOneAsync(stoppingToken); }
            catch (OperationCanceledException) { break; }
            catch (Exception ex)
            {
                logger.LogError(ex, "Transcription worker loop failed");
                worked = false;
            }
            if (!worked)
            {
                try { await Task.Delay(poll, stoppingToken); }
                catch (OperationCanceledException) { break; }
            }
        }
    }

    private async Task ResetStuckAsync(CancellationToken ct)
    {
        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var stuck = await db.Lectures.Where(l => l.VideoStatus == LectureVideoStatus.Transcribing).ToListAsync(ct);
        foreach (var lecture in stuck) lecture.VideoStatus = LectureVideoStatus.Uploaded;
        if (stuck.Count > 0) await db.SaveChangesAsync(ct);
    }

    private async Task<bool> ProcessOneAsync(CancellationToken ct)
    {
        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var lecture = await db.Lectures
            .Where(l => l.VideoStatus == LectureVideoStatus.Uploaded && l.VideoKey != null)
            .OrderBy(l => l.UpdatedAt).FirstOrDefaultAsync(ct);
        if (lecture is null) return false;

        lecture.VideoStatus = LectureVideoStatus.Transcribing;
        lecture.TranscriptionAttempts++;
        lecture.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        try
        {
            var result = await CallAiServiceAsync(lecture, ct);
            Validate(result);
            var old = await db.TranscriptSegments.Where(s => s.LectureId == lecture.Id).ToListAsync(ct);
            db.TranscriptSegments.RemoveRange(old);
            db.TranscriptSegments.AddRange(result.Segments.Select((s, i) => new TranscriptSegment
            {
                LectureId = lecture.Id, Index = i, Start = s.Start, End = s.End, Text = s.Text.Trim()
            }));
            lecture.VideoStatus = LectureVideoStatus.Transcribed;
            lecture.TranscriptionError = null;
            lecture.TranscriptLanguage = result.Language;
            lecture.DurationSeconds = result.Duration;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            lecture.VideoStatus = LectureVideoStatus.Failed;
            lecture.TranscriptionError = CleanError(ex);
            logger.LogWarning("Transcription failed for lecture {LectureId}: {Error}", lecture.Id, lecture.TranscriptionError);
        }
        lecture.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        if (lecture.VideoStatus == LectureVideoStatus.Transcribed)
        {
            var rag = scope.ServiceProvider.GetRequiredService<RagService>();
            await rag.RebuildChunksAsync(lecture, ct);
        }
        return true;
    }

    private async Task<TranscribeResponse> CallAiServiceAsync(Lecture lecture, CancellationToken ct)
    {
        var baseUrl = (config["Ai:TranscriptionBaseUrl"] ?? "http://127.0.0.1:8000").TrimEnd('/');
        var client = httpFactory.CreateClient("ai-transcription");
        client.Timeout = TimeSpan.FromMinutes(config.GetValue<int?>("Ai:TimeoutMinutes") ?? 35);
        client.DefaultRequestHeaders.ExpectContinue = false;
        using var response = await client.PostAsJsonAsync($"{baseUrl}/transcribe",
            new { lectureId = lecture.Id.ToString(), path = lecture.VideoKey }, ct);
        var body = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
            throw new InvalidOperationException(ExtractMessage(body) ?? $"AI service returned {(int)response.StatusCode}.");
        return JsonSerializer.Deserialize<TranscribeResponse>(body,
                   new JsonSerializerOptions { PropertyNameCaseInsensitive = true })
               ?? throw new InvalidOperationException("AI service returned an empty result.");
    }

    private static void Validate(TranscribeResponse result)
    {
        if (result.Segments is null || result.Segments.Count == 0)
            throw new InvalidOperationException("Transcription returned no segments.");
        if (result.Duration <= 0)
            throw new InvalidOperationException("Transcription returned an invalid duration.");
        double previousEnd = 0;
        foreach (var s in result.Segments)
        {
            if (string.IsNullOrWhiteSpace(s.Text))
                throw new InvalidOperationException("Transcription returned a blank segment.");
            if (s.Start < 0 || s.End < s.Start)
                throw new InvalidOperationException("Transcription returned invalid segment times.");
            if (s.Start < previousEnd - 1.0)
                throw new InvalidOperationException("Transcription segments are not in order.");
            if (s.End > result.Duration + 2.0)
                throw new InvalidOperationException("Transcription segment ends after the lecture duration.");
            previousEnd = Math.Max(previousEnd, s.End);
        }
        if (result.Segments[^1].End < result.Duration * 0.8)
            throw new InvalidOperationException("Transcription covers less than 80% of the lecture; it may be truncated.");
    }

    private static string? ExtractMessage(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("detail", out var detail) && detail.ValueKind == JsonValueKind.String)
                return detail.GetString();
            if (doc.RootElement.TryGetProperty("message", out var message))
                return message.GetString();
        }
        catch { /* fall through */ }
        return null;
    }

    private static string CleanError(Exception ex)
    {
        var message = ex is HttpRequestException
            ? $"Could not reach the AI transcription service ({ex.InnerException?.Message ?? ex.Message}). Check that it is running, then retry."
            : ex.Message;
        return message.Length > 500 ? message[..500] : message;
    }
}
