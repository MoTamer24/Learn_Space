using System.ComponentModel.DataAnnotations;
using System.Net.Http.Json;
using System.Text.Json;
using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Assessments;
using LearnSpace.Api.Modules.Catalog;
using LearnSpace.Api.Modules.Enrollments;
using LearnSpace.Api.Modules.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Pgvector;

namespace LearnSpace.Api.Modules.Content;

public static class RagConstants
{
    /// Must match the AI service EMBED_DIMENSION. Default embedder is
    /// gemini-embedding-001 (free tier) truncated to 768 via Matryoshka.
    /// Changing the model/dimension requires re-embedding every chunk.
    public const int EmbeddingDimension = 768;
}

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------
public record IndexingStatusDto(Guid LectureId, LectureIndexingStatus Status, string? Error,
    int ChunkCount, int ReadyChunkCount,
    LectureAutoPoolStatus AutoPoolStatus, string? AutoPoolError, int PoolQuestionCount);

public record RagChatRequest([param: Required, StringLength(2000)] string Question);
public record RagCitationDto(Guid ChunkId, Guid LectureId, string LectureTitle,
    double StartSeconds, double EndSeconds);
public record RagChatMessageDto(Guid Id, RagChatRole Role, string Text,
    List<RagCitationDto> Citations, DateTime CreatedAt);
public record RagChatReplyDto(RagChatMessageDto Question, RagChatMessageDto Answer);

public record GenerateQuizRequest(
    [param: Range(1, 20)] int Count = 5,
    Guid? TopicId = null,
    [param: StringLength(200)] string? Topic = null);

public record DraftQuestionDto(Guid Id, Guid? CourseId, Guid? LectureId, Guid? TopicId,
    string? SuggestedTopic,
    string Prompt, string Explanation, decimal Points, QuestionSource Source,
    QuestionStatus Status, double? SourceStartSeconds, double? SourceEndSeconds,
    List<DraftOptionDto> Options, DateTime CreatedAt);
public record DraftOptionDto(Guid Id, string Text, bool IsCorrect, int SortOrder);
public record UpdateDraftQuestionRequest(
    [param: Required, StringLength(5000)] string Prompt,
    [param: StringLength(5000)] string? Explanation,
    [param: Range(0.5, 100)] decimal Points,
    Guid? TopicId,
    List<DraftOptionRequest> Options,
    [param: StringLength(200)] string? SuggestedTopic = null);
public record DraftOptionRequest([param: Required, StringLength(2000)] string Text, bool IsCorrect);

// ---------------------------------------------------------------------------
// AI service client (chunk / embed / chat / quiz). Keys live in the ai
// container only; this API never sees provider keys.
// ---------------------------------------------------------------------------
public record AiChunk(int Index, double Start, double End, string Text);
public record AiChunkResponse(List<AiChunk> Chunks);
public record AiEmbedResponse(List<List<float>> Embeddings, string Model, int Dimension);
public record AiChatResponse(string Answer, List<int> Citations);
public record AiQuizQuestion(string Question, List<string> Options, int CorrectIndex,
    string Explanation, int ChunkIndex, double Start, double End, string? Topic = null);

public record AssembleQuizRequest(
    [param: Required, StringLength(200)] string Title,
    List<Guid> LectureIds,
    [param: Range(1, 50)] int Count = 10,
    [param: StringLength(200)] string? Topic = null,
    [param: Range(1, 600)] int DurationMinutes = 30);
public record AssembleQuizResultDto(Guid QuizId, string Title, int QuestionCount);
public record AiQuizResponse(List<AiQuizQuestion> Questions);

public class AiClient(IHttpClientFactory httpFactory, IConfiguration config)
{
    private string BaseUrl => (config["Ai:TranscriptionBaseUrl"] ?? "http://127.0.0.1:8000").TrimEnd('/');

    public async Task<T> PostAsync<T>(string path, object payload, CancellationToken ct)
    {
        var client = httpFactory.CreateClient("ai-transcription");
        client.Timeout = TimeSpan.FromMinutes(config.GetValue<int?>("Ai:TimeoutMinutes") ?? 35);
        client.DefaultRequestHeaders.ExpectContinue = false;
        HttpResponseMessage response;
        try
        {
            response = await client.PostAsJsonAsync($"{BaseUrl}{path}", payload, ct);
        }
        catch (HttpRequestException ex)
        {
            throw new InvalidOperationException(
                $"Could not reach the AI service ({ex.InnerException?.Message ?? ex.Message}). Check that it is running, then retry.");
        }
        using (response)
        {
            var body = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
                throw new InvalidOperationException(ExtractMessage(body) ?? $"AI service returned {(int)response.StatusCode}.");
            return JsonSerializer.Deserialize<T>(body,
                       new JsonSerializerOptions { PropertyNameCaseInsensitive = true })
                   ?? throw new InvalidOperationException("AI service returned an empty result.");
        }
    }

    private static string? ExtractMessage(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("detail", out var detail) && detail.ValueKind == JsonValueKind.String)
                return detail.GetString();
        }
        catch { /* fall through */ }
        return null;
    }
}

// ---------------------------------------------------------------------------
// Indexing: segments -> chunks (Pending) -> embeddings (Ready).
// ---------------------------------------------------------------------------
public class RagService(AppDbContext db, EnrollmentService access, AiClient ai)
{
    /// Draft questions auto-generated into the pool once a lecture is indexed.
    public const int AutoPoolQuestionCount = 10;

    /// "ar" when Arabic script is a real share of the text, else "en".
    /// English terms inside Arabic speech stay a minority.
    internal static string DetectLanguage(string text)
    {
        var letters = text.Where(char.IsLetter).ToList();
        if (letters.Count == 0) return "ar";
        var arabic = letters.Count(c => c is >= '\u0600' and <= '\u06FF');
        return (double)arabic / letters.Count >= 0.25 ? "ar" : "en";
    }

    public async Task<IndexingStatusDto> IndexingStatusAsync(Guid userId, Guid courseId, Guid lectureId, CancellationToken ct = default)
    {
        await access.RequireCanViewAsync(userId, courseId, ct);
        var lecture = await RequireLectureAsync(courseId, lectureId, ct);
        var total = await db.TranscriptChunks.CountAsync(c => c.LectureId == lectureId, ct);
        var ready = await db.TranscriptChunks.CountAsync(
            c => c.LectureId == lectureId && c.EmbeddingStatus == ChunkEmbeddingStatus.Ready, ct);
        var poolCount = await db.QuizQuestions.CountAsync(
            q => q.LectureId == lectureId && q.QuizId == null && q.Source == QuestionSource.Ai, ct);
        return new IndexingStatusDto(lecture.Id, lecture.IndexingStatus, lecture.IndexingError,
            total, ready, lecture.AutoPoolStatus, lecture.AutoPoolError, poolCount);
    }

    /// Teacher-triggered (re)index: rebuild chunks from stored segments.
    public async Task<IndexingStatusDto> ReindexAsync(Guid teacherId, Guid courseId, Guid lectureId, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var lecture = await RequireLectureAsync(courseId, lectureId, ct);
        if (lecture.VideoStatus != LectureVideoStatus.Transcribed)
            throw AppException.Conflict("Lecture has no transcript to index yet.");
        await RebuildChunksAsync(lecture, ct);
        return await IndexingStatusAsync(teacherId, courseId, lectureId, ct);
    }

    /// Called by the transcription worker after segments are saved, and by
    /// ReindexAsync. Chunking failure marks indexing Failed but never loses
    /// the transcript itself.
    public async Task RebuildChunksAsync(Lecture lecture, CancellationToken ct = default)
    {
        var segments = await db.TranscriptSegments.AsNoTracking()
            .Where(s => s.LectureId == lecture.Id).OrderBy(s => s.Index)
            .Select(s => new { start = s.Start, end = s.End, text = s.Text }).ToListAsync(ct);
        try
        {
            var result = await ai.PostAsync<AiChunkResponse>("/chunk",
                new { segments }, ct);
            if (result.Chunks.Count == 0)
                throw new InvalidOperationException("Chunking returned no chunks.");
            var old = await db.TranscriptChunks.Where(c => c.LectureId == lecture.Id).ToListAsync(ct);
            db.TranscriptChunks.RemoveRange(old);
            db.TranscriptChunks.AddRange(result.Chunks.Select(c => new TranscriptChunk
            {
                LectureId = lecture.Id,
                CourseId = lecture.CourseId,
                Index = c.Index,
                StartSeconds = c.Start,
                EndSeconds = c.End,
                Text = c.Text,
                Embedding = null,
                EmbeddingStatus = ChunkEmbeddingStatus.Pending,
            }));
            lecture.IndexingStatus = LectureIndexingStatus.Pending;
            lecture.IndexingError = null;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            lecture.IndexingStatus = LectureIndexingStatus.Failed;
            lecture.IndexingError = Truncate(ex.Message);
        }
        lecture.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    // -----------------------------------------------------------------------
    // RAG chat: retrieval is restricted to this course's Ready chunks.
    // -----------------------------------------------------------------------
    public async Task<RagChatReplyDto> ChatAsync(Guid userId, Guid courseId, RagChatRequest request, CancellationToken ct = default)
    {
        await access.RequireCanViewAsync(userId, courseId, ct);
        var question = Input.Required(request.Question, "Question", 2000);

        var embed = await ai.PostAsync<AiEmbedResponse>("/embed",
            new { texts = new[] { question }, kind = "query" }, ct);
        var vector = embed.Embeddings.FirstOrDefault()
            ?? throw AppException.BadRequest("Could not embed the question.");
        if (vector.Count != RagConstants.EmbeddingDimension)
            throw AppException.BadRequest(
                $"Embedding dimension {vector.Count} does not match {RagConstants.EmbeddingDimension}; check EMBED_DIMENSION on the AI service.");

        var hits = await SearchChunksAsync(courseId, vector, 6, ct);
        if (hits.Count == 0)
            throw AppException.Conflict("No indexed lectures in this course yet. Ask the teacher to upload and transcribe a lecture first.");

        var lectureTitles = await db.Lectures.AsNoTracking()
            .Where(l => hits.Select(h => h.LectureId).Contains(l.Id))
            .ToDictionaryAsync(l => l.Id, l => l.Title, ct);
        var payloadChunks = hits.Select((h, i) => new
        {
            index = i,
            start = h.StartSeconds,
            end = h.EndSeconds,
            text = h.Text,
            lectureTitle = lectureTitles.GetValueOrDefault(h.LectureId, ""),
        }).ToList();
        var reply = await ai.PostAsync<AiChatResponse>("/chat",
            new { question, chunks = payloadChunks, language = DetectLanguage(question) }, ct);

        var citations = (reply.Citations ?? [])
            .Where(i => i >= 0 && i < hits.Count).Distinct()
            .Select(i => new RagCitationDto(hits[i].Id, hits[i].LectureId,
                lectureTitles.GetValueOrDefault(hits[i].LectureId, ""),
                hits[i].StartSeconds, hits[i].EndSeconds)).ToList();

        var session = await db.RagChatSessions.SingleOrDefaultAsync(
            s => s.CourseId == courseId && s.StudentUserId == userId, ct);
        if (session is null)
        {
            session = new RagChatSession { CourseId = courseId, StudentUserId = userId };
            db.RagChatSessions.Add(session);
        }
        var qMsg = new RagChatMessage { SessionId = session.Id, Role = RagChatRole.Student, Text = question };
        var aMsg = new RagChatMessage
        {
            SessionId = session.Id,
            Role = RagChatRole.Assistant,
            Text = reply.Answer,
            CitationsJson = JsonSerializer.Serialize(citations),
        };
        db.RagChatMessages.AddRange(qMsg, aMsg);
        session.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return new RagChatReplyDto(ToDto(qMsg), ToDto(aMsg));
    }

    public async Task<List<RagChatMessageDto>> ChatHistoryAsync(Guid userId, Guid courseId, CancellationToken ct = default)
    {
        await access.RequireCanViewAsync(userId, courseId, ct);
        var session = await db.RagChatSessions.AsNoTracking().SingleOrDefaultAsync(
            s => s.CourseId == courseId && s.StudentUserId == userId, ct);
        if (session is null) return [];
        var messages = await db.RagChatMessages.AsNoTracking()
            .Where(m => m.SessionId == session.Id).OrderBy(m => m.CreatedAt).ToListAsync(ct);
        return messages.Select(ToDto).ToList();
    }

    private async Task<List<TranscriptChunk>> SearchChunksAsync(
        Guid courseId, List<float> vector, int limit, CancellationToken ct)
    {
        var literal = "[" + string.Join(",", vector.Select(v =>
            v.ToString("R", System.Globalization.CultureInfo.InvariantCulture))) + "]";
        return await db.TranscriptChunks.FromSqlRaw(
                """
                SELECT * FROM "TranscriptChunks"
                WHERE "CourseId" = {0} AND "EmbeddingStatus" = 'Ready' AND "Embedding" IS NOT NULL
                ORDER BY "Embedding" <=> {1}::vector
                LIMIT {2}
                """, courseId, literal, limit)
            .AsNoTracking().ToListAsync(ct);
    }

    private static RagChatMessageDto ToDto(RagChatMessage m)
    {
        var citations = JsonSerializer.Deserialize<List<RagCitationDto>>(m.CitationsJson,
            new JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? [];
        return new RagChatMessageDto(m.Id, m.Role, m.Text, citations, m.CreatedAt);
    }

    // -----------------------------------------------------------------------
    // AI quiz generator -> Draft pool -> teacher review.
    // -----------------------------------------------------------------------
    public async Task<List<DraftQuestionDto>> GenerateQuizAsync(
        Guid teacherId, Guid courseId, Guid lectureId, GenerateQuizRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var lecture = await RequireLectureAsync(courseId, lectureId, ct);
        if (request.TopicId is not null &&
            !await db.CourseTopics.AnyAsync(t => t.Id == request.TopicId && t.CourseId == courseId, ct))
            throw AppException.BadRequest("Topic does not belong to this course.");
        var created = await GenerateDraftsAsync(lecture, request.Count, request.Topic, request.TopicId, ct);
        return await DraftDtosAsync(created.Select(q => q.Id).ToList(), ct);
    }

    /// Shared by manual generation and the automatic pool worker. Quiz
    /// language follows the lecture transcript, not a fixed default.
    internal async Task<List<QuizQuestion>> GenerateDraftsAsync(
        Lecture lecture, int count, string? topic, Guid? topicId, CancellationToken ct)
    {
        var chunks = await db.TranscriptChunks.AsNoTracking()
            .Where(c => c.LectureId == lecture.Id).OrderBy(c => c.Index).ToListAsync(ct);
        if (chunks.Count == 0)
            throw AppException.Conflict("Lecture is not indexed yet; transcribe and index it first.");
        var language = DetectLanguage(string.Join(" ", chunks.Select(c => c.Text)));
        var result = await ai.PostAsync<AiQuizResponse>("/quiz", new
        {
            chunks = chunks.Select(c => new
            {
                index = c.Index, start = c.StartSeconds, end = c.EndSeconds, text = c.Text,
            }).ToList(),
            count,
            topic,
            language,
        }, ct);
        if (result.Questions.Count == 0)
            throw AppException.BadRequest("The AI returned no valid questions. Try again.");

        var courseTopics = await db.CourseTopics.AsNoTracking()
            .Where(t => t.CourseId == lecture.CourseId).ToListAsync(ct);
        var created = new List<QuizQuestion>();
        foreach (var q in result.Questions)
        {
            var suggested = string.IsNullOrWhiteSpace(q.Topic) ? null : q.Topic.Trim();
            // Link straight to an existing course topic when the AI suggestion
            // matches one; otherwise keep it as a suggestion for the teacher.
            var matched = topicId ?? courseTopics
                .FirstOrDefault(t => suggested is not null &&
                    string.Equals(t.Name, suggested, StringComparison.OrdinalIgnoreCase))?.Id;
            var question = new QuizQuestion
            {
                QuizId = null,
                CourseId = lecture.CourseId,
                LectureId = lecture.Id,
                TopicId = matched,
                SuggestedTopic = matched is null ? suggested : null,
                Type = QuestionType.MultipleChoice,
                Prompt = q.Question.Trim(),
                Explanation = q.Explanation?.Trim() ?? "",
                Points = 1,
                Source = QuestionSource.Ai,
                Status = QuestionStatus.Draft,
                SourceStartSeconds = q.Start,
                SourceEndSeconds = q.End,
            };
            db.QuizQuestions.Add(question);
            for (var i = 0; i < q.Options.Count; i++)
                db.QuizOptions.Add(new QuizOption
                {
                    QuestionId = question.Id,
                    Text = q.Options[i].Trim(),
                    IsCorrect = i == q.CorrectIndex,
                    SortOrder = i,
                });
            created.Add(question);
        }
        await db.SaveChangesAsync(ct);
        return created;
    }

    /// One-click quiz assembly from APPROVED pool questions only. Drafts are
    /// never silently used: if there are not enough approved questions the
    /// teacher is told exactly how many are available vs requested.
    public async Task<AssembleQuizResultDto> AssembleQuizAsync(
        Guid teacherId, Guid courseId, AssembleQuizRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var title = Input.Required(request.Title, "Title", 200);
        var lectureIds = (request.LectureIds ?? []).Distinct().ToList();
        if (lectureIds.Count == 0)
            throw AppException.BadRequest("Pick at least one lecture.");
        var validLectures = await db.Lectures.AsNoTracking()
            .Where(l => l.CourseId == courseId && lectureIds.Contains(l.Id))
            .Select(l => l.Id).ToListAsync(ct);
        if (validLectures.Count != lectureIds.Count)
            throw AppException.BadRequest("A picked lecture does not belong to this course.");

        var pool = await db.QuizQuestions.AsNoTracking()
            .Where(q => q.CourseId == courseId && q.QuizId == null &&
                        q.Status == QuestionStatus.Approved &&
                        q.LectureId != null && lectureIds.Contains(q.LectureId.Value))
            .ToListAsync(ct);
        if (!string.IsNullOrWhiteSpace(request.Topic))
        {
            var needle = request.Topic.Trim();
            var topicNames = await db.CourseTopics.AsNoTracking()
                .Where(t => t.CourseId == courseId)
                .ToDictionaryAsync(t => t.Id, t => t.Name, ct);
            pool = pool.Where(q =>
                (q.SuggestedTopic?.Contains(needle, StringComparison.OrdinalIgnoreCase) ?? false) ||
                (q.TopicId is not null && topicNames.TryGetValue(q.TopicId.Value, out var name) &&
                 name.Contains(needle, StringComparison.OrdinalIgnoreCase))).ToList();
        }
        var picked = pool
            .OrderBy(q => lectureIds.IndexOf(q.LectureId!.Value))
            .ThenBy(q => q.SourceStartSeconds ?? 0)
            .Take(request.Count).ToList();
        if (picked.Count < request.Count)
            throw AppException.Conflict(
                $"Only {picked.Count} approved question(s) match this selection, but {request.Count} were requested. " +
                "Approve more drafts in the question pool, widen the lectures/topic, or lower the count.");

        var quiz = new Quiz
        {
            CourseId = courseId,
            LectureId = lectureIds.Count == 1 ? lectureIds[0] : null,
            Title = title,
            Instructions = "",
            Status = AssessmentStatus.Draft,
            DurationMinutes = request.DurationMinutes,
        };
        db.Quizzes.Add(quiz);
        var options = await db.QuizOptions.AsNoTracking()
            .Where(o => picked.Select(q => q.Id).Contains(o.QuestionId))
            .OrderBy(o => o.SortOrder).ToListAsync(ct);
        for (var i = 0; i < picked.Count; i++)
        {
            var src = picked[i];
            var copy = new QuizQuestion
            {
                QuizId = quiz.Id,
                CourseId = courseId,
                LectureId = src.LectureId,
                TopicId = src.TopicId,
                SuggestedTopic = src.SuggestedTopic,
                Type = src.Type,
                Prompt = src.Prompt,
                Explanation = src.Explanation,
                Points = src.Points,
                SortOrder = i,
                Source = src.Source,
                Status = QuestionStatus.Approved,
                SourceStartSeconds = src.SourceStartSeconds,
                SourceEndSeconds = src.SourceEndSeconds,
            };
            db.QuizQuestions.Add(copy);
            foreach (var o in options.Where(o => o.QuestionId == src.Id))
                db.QuizOptions.Add(new QuizOption
                {
                    QuestionId = copy.Id, Text = o.Text,
                    IsCorrect = o.IsCorrect, SortOrder = o.SortOrder,
                });
        }
        await db.SaveChangesAsync(ct);
        return new AssembleQuizResultDto(quiz.Id, quiz.Title, picked.Count);
    }

    /// Accept the AI-suggested topic: create (or reuse) the course topic and
    /// link the question to it, clearing the suggestion.
    public async Task<DraftQuestionDto> AcceptSuggestedTopicAsync(
        Guid teacherId, Guid courseId, Guid questionId, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var question = await RequirePoolQuestionAsync(courseId, questionId, ct);
        if (string.IsNullOrWhiteSpace(question.SuggestedTopic))
            throw AppException.BadRequest("This question has no suggested topic to accept.");
        var name = question.SuggestedTopic.Trim();
        var topic = await db.CourseTopics.FirstOrDefaultAsync(
            t => t.CourseId == courseId && t.Name == name, ct);
        if (topic is null)
        {
            topic = new CourseTopic { CourseId = courseId, Name = name, Description = "" };
            db.CourseTopics.Add(topic);
        }
        question.TopicId = topic.Id;
        question.SuggestedTopic = null;
        question.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return (await DraftDtosAsync([question.Id], ct))[0];
    }

    public async Task<List<DraftQuestionDto>> ListPoolAsync(
        Guid teacherId, Guid courseId, QuestionStatus? status, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var ids = await db.QuizQuestions.AsNoTracking()
            .Where(q => q.CourseId == courseId && q.QuizId == null &&
                        (status == null || q.Status == status))
            .OrderByDescending(q => q.CreatedAt).Select(q => q.Id).ToListAsync(ct);
        return await DraftDtosAsync(ids, ct);
    }

    public async Task<DraftQuestionDto> ReviewAsync(
        Guid teacherId, Guid courseId, Guid questionId, QuestionStatus decision, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        if (decision is not (QuestionStatus.Approved or QuestionStatus.Rejected))
            throw AppException.BadRequest("Decision must be Approved or Rejected.");
        var question = await RequirePoolQuestionAsync(courseId, questionId, ct);
        question.Status = decision;
        question.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return (await DraftDtosAsync([question.Id], ct))[0];
    }

    public async Task<DraftQuestionDto> UpdateDraftAsync(
        Guid teacherId, Guid courseId, Guid questionId, UpdateDraftQuestionRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var question = await RequirePoolQuestionAsync(courseId, questionId, ct);
        if (request.Options.Count < 2 || request.Options.Count(o => o.IsCorrect) != 1 ||
            request.Options.Any(o => string.IsNullOrWhiteSpace(o.Text)))
            throw AppException.BadRequest("A question needs at least two options and exactly one correct answer.");
        if (request.TopicId is not null &&
            !await db.CourseTopics.AnyAsync(t => t.Id == request.TopicId && t.CourseId == courseId, ct))
            throw AppException.BadRequest("Topic does not belong to this course.");
        question.Prompt = Input.Required(request.Prompt, "Prompt", 5000);
        question.Explanation = request.Explanation?.Trim() ?? "";
        question.Points = request.Points;
        question.TopicId = request.TopicId;
        question.SuggestedTopic = request.TopicId is null &&
            !string.IsNullOrWhiteSpace(request.SuggestedTopic)
            ? request.SuggestedTopic.Trim() : null;
        var old = await db.QuizOptions.Where(o => o.QuestionId == question.Id).ToListAsync(ct);
        db.QuizOptions.RemoveRange(old);
        for (var i = 0; i < request.Options.Count; i++)
            db.QuizOptions.Add(new QuizOption
            {
                QuestionId = question.Id,
                Text = request.Options[i].Text.Trim(),
                IsCorrect = request.Options[i].IsCorrect,
                SortOrder = i,
            });
        question.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return (await DraftDtosAsync([question.Id], ct))[0];
    }

    private async Task<QuizQuestion> RequirePoolQuestionAsync(Guid courseId, Guid questionId, CancellationToken ct)
        => await db.QuizQuestions.SingleOrDefaultAsync(
               q => q.Id == questionId && q.CourseId == courseId && q.QuizId == null, ct)
           ?? throw AppException.NotFound("Draft question not found.");

    private async Task<List<DraftQuestionDto>> DraftDtosAsync(List<Guid> ids, CancellationToken ct)
    {
        var questions = await db.QuizQuestions.AsNoTracking()
            .Where(q => ids.Contains(q.Id)).ToListAsync(ct);
        var options = await db.QuizOptions.AsNoTracking()
            .Where(o => ids.Contains(o.QuestionId)).OrderBy(o => o.SortOrder).ToListAsync(ct);
        var byQuestion = options.GroupBy(o => o.QuestionId)
            .ToDictionary(g => g.Key, g => g.Select(o =>
                new DraftOptionDto(o.Id, o.Text, o.IsCorrect, o.SortOrder)).ToList());
        return ids.Select(id => questions.Single(q => q.Id == id))
            .Select(q => new DraftQuestionDto(q.Id, q.CourseId, q.LectureId, q.TopicId,
                q.SuggestedTopic,
                q.Prompt, q.Explanation, q.Points, q.Source, q.Status,
                q.SourceStartSeconds, q.SourceEndSeconds,
                byQuestion.GetValueOrDefault(q.Id, []), q.CreatedAt)).ToList();
    }

    private async Task<Lecture> RequireLectureAsync(Guid courseId, Guid lectureId, CancellationToken ct)
        => await db.Lectures.SingleOrDefaultAsync(l => l.Id == lectureId && l.CourseId == courseId, ct)
           ?? throw AppException.NotFound("Lecture not found.");

    internal static string Truncate(string message)
        => message.Length > 500 ? message[..500] : message;
}

// ---------------------------------------------------------------------------
// Background embedding worker: Pending chunks -> Ready/Failed.
// ---------------------------------------------------------------------------
public class IndexingWorker(
    IServiceScopeFactory scopes, IConfiguration config, ILogger<IndexingWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (config.GetValue<bool?>("Ai:TranscriptionEnabled") == false) return;
        await ResetStuckAsync(stoppingToken);
        var poll = TimeSpan.FromSeconds(config.GetValue<int?>("Ai:PollSeconds") ?? 5);
        while (!stoppingToken.IsCancellationRequested)
        {
            bool worked;
            try { worked = await ProcessOneLectureAsync(stoppingToken); }
            catch (OperationCanceledException) { break; }
            catch (Exception ex)
            {
                logger.LogError(ex, "Indexing worker loop failed");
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
        var stuck = await db.Lectures.Where(l => l.IndexingStatus == LectureIndexingStatus.Indexing).ToListAsync(ct);
        foreach (var lecture in stuck) lecture.IndexingStatus = LectureIndexingStatus.Pending;
        if (stuck.Count > 0) await db.SaveChangesAsync(ct);
        // Backfill: lectures transcribed before Phase 3 have a transcript but
        // were never chunked. Build their chunks once on startup.
        var unindexed = await db.Lectures
            .Where(l => l.VideoStatus == LectureVideoStatus.Transcribed &&
                        l.IndexingStatus == LectureIndexingStatus.None)
            .ToListAsync(ct);
        if (unindexed.Count > 0)
        {
            var rag = scope.ServiceProvider.GetRequiredService<RagService>();
            foreach (var lecture in unindexed)
            {
                logger.LogInformation("Backfilling search index for lecture {LectureId}", lecture.Id);
                await rag.RebuildChunksAsync(lecture, ct);
            }
        }
        // Interrupted auto-generation: mark Failed (teacher can generate
        // manually) instead of silently retrying on every restart.
        var interrupted = await db.Lectures
            .Where(l => l.AutoPoolStatus == LectureAutoPoolStatus.Generating).ToListAsync(ct);
        foreach (var lecture in interrupted)
        {
            lecture.AutoPoolStatus = LectureAutoPoolStatus.Failed;
            lecture.AutoPoolError = "Auto generation was interrupted by a restart; generate manually from the lecture page.";
        }
        if (interrupted.Count > 0) await db.SaveChangesAsync(ct);
        // Lectures indexed before auto-pool existed: generate once now.
        var needPool = await db.Lectures
            .Where(l => l.IndexingStatus == LectureIndexingStatus.Ready &&
                        l.AutoPoolStatus == LectureAutoPoolStatus.None)
            .ToListAsync(ct);
        foreach (var lecture in needPool)
            await AutoGeneratePoolAsync(scope, lecture, ct);
    }

    /// Once per lecture, right after indexing first reaches Ready: draft
    /// questions into the pool so the teacher only reviews/assembles.
    /// Guarded by AutoPoolStatus so restarts/reindex never loop-generate.
    private async Task AutoGeneratePoolAsync(IServiceScope scope, Lecture lecture, CancellationToken ct)
    {
        if (lecture.AutoPoolStatus != LectureAutoPoolStatus.None) return;
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var rag = scope.ServiceProvider.GetRequiredService<RagService>();
        lecture.AutoPoolStatus = LectureAutoPoolStatus.Generating;
        lecture.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        try
        {
            var created = await rag.GenerateDraftsAsync(
                lecture, RagService.AutoPoolQuestionCount, null, null, ct);
            lecture.AutoPoolStatus = LectureAutoPoolStatus.Ready;
            lecture.AutoPoolError = null;
            logger.LogInformation(
                "Auto-generated {Count} draft questions for lecture {LectureId}",
                created.Count, lecture.Id);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            lecture.AutoPoolStatus = LectureAutoPoolStatus.Failed;
            lecture.AutoPoolError = RagService.Truncate(ex.Message);
            logger.LogWarning("Auto question pool failed for lecture {LectureId}: {Error}",
                lecture.Id, lecture.AutoPoolError);
        }
        lecture.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    private async Task<bool> ProcessOneLectureAsync(CancellationToken ct)
    {
        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var ai = scope.ServiceProvider.GetRequiredService<AiClient>();
        var lecture = await db.Lectures
            .Where(l => l.IndexingStatus == LectureIndexingStatus.Pending)
            .OrderBy(l => l.UpdatedAt).FirstOrDefaultAsync(ct);
        if (lecture is null) return false;

        lecture.IndexingStatus = LectureIndexingStatus.Indexing;
        lecture.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        try
        {
            var chunks = await db.TranscriptChunks
                .Where(c => c.LectureId == lecture.Id &&
                            c.EmbeddingStatus == ChunkEmbeddingStatus.Pending)
                .OrderBy(c => c.Index).ToListAsync(ct);
            foreach (var batch in chunks.Chunk(32))
            {
                var result = await ai.PostAsync<AiEmbedResponse>("/embed",
                    new { texts = batch.Select(c => c.Text).ToArray(), kind = "document" }, ct);
                if (result.Embeddings.Count != batch.Length)
                    throw new InvalidOperationException("Embedding count does not match chunk count.");
                for (var i = 0; i < batch.Length; i++)
                {
                    if (result.Embeddings[i].Count != RagConstants.EmbeddingDimension)
                        throw new InvalidOperationException(
                            $"Embedding dimension {result.Embeddings[i].Count} does not match {RagConstants.EmbeddingDimension}; check EMBED_DIMENSION on the AI service.");
                    batch[i].Embedding = new Vector(result.Embeddings[i].ToArray());
                    batch[i].EmbeddingStatus = ChunkEmbeddingStatus.Ready;
                    batch[i].EmbeddingError = null;
                }
                await db.SaveChangesAsync(ct);
            }
            lecture.IndexingStatus = LectureIndexingStatus.Ready;
            lecture.IndexingError = null;
            lecture.UpdatedAt = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            await AutoGeneratePoolAsync(scope, lecture, ct);
            return true;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            lecture.IndexingStatus = LectureIndexingStatus.Failed;
            lecture.IndexingError = RagService.Truncate(ex.Message);
            logger.LogWarning("Indexing failed for lecture {LectureId}: {Error}", lecture.Id, lecture.IndexingError);
        }
        lecture.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return true;
    }
}

// ---------------------------------------------------------------------------
// Controllers
// ---------------------------------------------------------------------------
[ApiController, Route("api/courses/{courseId:guid}"), Authorize]
public class RagController(RagService rag) : ControllerBase
{
    [HttpPost("chat")]
    public Task<RagChatReplyDto> Chat(Guid courseId, RagChatRequest request, CancellationToken ct)
        => rag.ChatAsync(User.GetUserId(), courseId, request, ct);

    [HttpGet("chat/history")]
    public Task<List<RagChatMessageDto>> History(Guid courseId, CancellationToken ct)
        => rag.ChatHistoryAsync(User.GetUserId(), courseId, ct);

    [HttpGet("lectures/{lectureId:guid}/indexing")]
    public Task<IndexingStatusDto> Indexing(Guid courseId, Guid lectureId, CancellationToken ct)
        => rag.IndexingStatusAsync(User.GetUserId(), courseId, lectureId, ct);

    [HttpPost("lectures/{lectureId:guid}/reindex"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<ActionResult<IndexingStatusDto>> Reindex(Guid courseId, Guid lectureId, CancellationToken ct)
        => Accepted(await rag.ReindexAsync(User.GetUserId(), courseId, lectureId, ct));

    [HttpPost("lectures/{lectureId:guid}/generate-quiz"), Authorize(Roles = AppRoles.Teacher)]
    public Task<List<DraftQuestionDto>> GenerateQuiz(
        Guid courseId, Guid lectureId, GenerateQuizRequest request, CancellationToken ct)
        => rag.GenerateQuizAsync(User.GetUserId(), courseId, lectureId, request, ct);

    [HttpGet("question-pool"), Authorize(Roles = AppRoles.Teacher)]
    public Task<List<DraftQuestionDto>> Pool(Guid courseId, [FromQuery] QuestionStatus? status, CancellationToken ct)
        => rag.ListPoolAsync(User.GetUserId(), courseId, status, ct);

    [HttpPost("question-pool/{questionId:guid}/approve"), Authorize(Roles = AppRoles.Teacher)]
    public Task<DraftQuestionDto> Approve(Guid courseId, Guid questionId, CancellationToken ct)
        => rag.ReviewAsync(User.GetUserId(), courseId, questionId, QuestionStatus.Approved, ct);

    [HttpPost("question-pool/{questionId:guid}/reject"), Authorize(Roles = AppRoles.Teacher)]
    public Task<DraftQuestionDto> Reject(Guid courseId, Guid questionId, CancellationToken ct)
        => rag.ReviewAsync(User.GetUserId(), courseId, questionId, QuestionStatus.Rejected, ct);

    [HttpPost("question-pool/{questionId:guid}/accept-topic"), Authorize(Roles = AppRoles.Teacher)]
    public Task<DraftQuestionDto> AcceptTopic(Guid courseId, Guid questionId, CancellationToken ct)
        => rag.AcceptSuggestedTopicAsync(User.GetUserId(), courseId, questionId, ct);

    [HttpPost("assemble-quiz"), Authorize(Roles = AppRoles.Teacher)]
    public Task<AssembleQuizResultDto> AssembleQuiz(
        Guid courseId, AssembleQuizRequest request, CancellationToken ct)
        => rag.AssembleQuizAsync(User.GetUserId(), courseId, request, ct);

    [HttpPut("question-pool/{questionId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public Task<DraftQuestionDto> UpdateDraft(
        Guid courseId, Guid questionId, UpdateDraftQuestionRequest request, CancellationToken ct)
        => rag.UpdateDraftAsync(User.GetUserId(), courseId, questionId, request, ct);
}
