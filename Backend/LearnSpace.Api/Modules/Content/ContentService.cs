using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Common.Storage;
using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Assessments;
using LearnSpace.Api.Modules.Catalog;
using LearnSpace.Api.Modules.Enrollments;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Content;

public class ContentService(
    AppDbContext db,
    EnrollmentService access,
    IStorageService storage,
    UploadValidator uploads)
{
    public async Task<List<TopicDto>> ListTopicsAsync(Guid userId, Guid courseId, CancellationToken ct = default)
    {
        await access.RequireCanViewAsync(userId, courseId, ct);
        return await db.CourseTopics.AsNoTracking().Where(t => t.CourseId == courseId)
            .OrderBy(t => t.SortOrder).ThenBy(t => t.Name)
            .Select(t => new TopicDto(t.Id, t.CourseId, t.Name, t.Description, t.SortOrder, t.ParentTopicId, t.Level, t.Status, t.ProposedByAi)).ToListAsync(ct);
    }

    public async Task<TopicDto> CreateTopicAsync(Guid teacherId, Guid courseId, TopicRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var name = Input.Required(request.Name, "Topic name", 160);
        if (await db.CourseTopics.AnyAsync(t => t.CourseId == courseId && t.Name.ToLower() == name.ToLower(), ct))
            throw AppException.Conflict("A topic with this name already exists in the course.");
        var topic = new CourseTopic
        {
            CourseId = courseId,
            Name = name,
            Description = Input.Optional(request.Description, 1000),
            SortOrder = request.SortOrder
        };
        db.CourseTopics.Add(topic);
        await db.SaveChangesAsync(ct);
        return ToDto(topic);
    }

    public async Task<TopicDto> UpdateTopicAsync(
        Guid teacherId, Guid courseId, Guid topicId, TopicRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var topic = await db.CourseTopics.SingleOrDefaultAsync(t => t.Id == topicId && t.CourseId == courseId, ct)
            ?? throw AppException.NotFound("Topic not found.");
        var name = Input.Required(request.Name, "Topic name", 160);
        if (await db.CourseTopics.AnyAsync(t => t.CourseId == courseId && t.Id != topicId && t.Name.ToLower() == name.ToLower(), ct))
            throw AppException.Conflict("A topic with this name already exists in the course.");
        topic.Name = name;
        topic.Description = Input.Optional(request.Description, 1000);
        topic.SortOrder = request.SortOrder;
        await db.SaveChangesAsync(ct);
        return ToDto(topic);
    }

    public async Task DeleteTopicAsync(Guid teacherId, Guid courseId, Guid topicId, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var topic = await db.CourseTopics.SingleOrDefaultAsync(t => t.Id == topicId && t.CourseId == courseId, ct)
            ?? throw AppException.NotFound("Topic not found.");
        db.CourseTopics.Remove(topic);
        await db.SaveChangesAsync(ct);
    }

    public async Task<List<LectureDto>> ListLecturesAsync(Guid userId, Guid courseId, CancellationToken ct = default)
    {
        var course = await access.RequireCanViewAsync(userId, courseId, ct);
        var query = db.Lectures.AsNoTracking().Where(l => l.CourseId == courseId);
        if (course.TeacherId != userId)
            query = query.Where(l => l.Status == LectureStatus.Published);
        var lectures = await query.OrderBy(l => l.SortOrder).ThenBy(l => l.CreatedAt).ToListAsync(ct);
        return await ToDtosAsync(lectures, userId, ct);
    }

    public async Task<LectureDto> CreateLectureAsync(
        Guid teacherId, Guid courseId, LectureRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var lecture = new Lecture { CourseId = courseId };
        ApplyLectureRequest(lecture, request);
        db.Lectures.Add(lecture);
        await db.SaveChangesAsync(ct);
        return (await ToDtosAsync([lecture], teacherId, ct))[0];
    }

    public async Task<LectureDto> UpdateLectureAsync(
        Guid teacherId, Guid courseId, Guid lectureId, LectureRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var lecture = await RequireLectureAsync(courseId, lectureId, ct);
        ApplyLectureRequest(lecture, request);
        await db.SaveChangesAsync(ct);
        return (await ToDtosAsync([lecture], teacherId, ct))[0];
    }

    public async Task DeleteLectureAsync(Guid teacherId, Guid courseId, Guid lectureId, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var lecture = await RequireLectureAsync(courseId, lectureId, ct);
        var resourceKeys = await db.LectureResources.AsNoTracking()
            .Where(r => r.LectureId == lectureId && r.StorageKey != null)
            .Select(r => r.StorageKey!).ToListAsync(ct);
        db.Lectures.Remove(lecture);
        await db.SaveChangesAsync(ct);
        if (lecture.VideoKey is not null) await storage.TryDeleteAsync(lecture.VideoKey);
        foreach (var key in resourceKeys) await storage.TryDeleteAsync(key);
    }

    public async Task<LectureDto> UploadVideoAsync(
        Guid teacherId, Guid courseId, Guid lectureId, IFormFile file, CancellationToken ct = default)
    {
        uploads.Validate(file, UploadKinds.Video);
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var lecture = await RequireLectureAsync(courseId, lectureId, ct);
        await using var stream = file.OpenReadStream();
        var newKey = await storage.SaveAsync(stream, file.FileName, ct);
        var oldKey = lecture.VideoKey;
        try
        {
            lecture.VideoKey = newKey;
            lecture.VideoFileName = UploadValidator.CleanFileName(file.FileName);
            lecture.VideoContentType = UploadValidator.ContentTypeFor(file.FileName);
            lecture.VideoSizeBytes = file.Length;
            lecture.VideoStatus = LectureVideoStatus.Uploaded;
            lecture.TranscriptionError = null;
            lecture.TranscriptLanguage = null;
            lecture.DurationSeconds = null;
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            await storage.TryDeleteAsync(newKey);
            throw;
        }
        if (oldKey is not null) await storage.TryDeleteAsync(oldKey);
        return (await ToDtosAsync([lecture], teacherId, ct))[0];
    }

    public async Task<(Stream Content, string ContentType, string FileName)> OpenVideoAsync(
        Guid userId, Guid courseId, Guid lectureId, CancellationToken ct = default)
    {
        var course = await access.RequireCanViewAsync(userId, courseId, ct);
        var lecture = await db.Lectures.AsNoTracking().SingleOrDefaultAsync(l => l.Id == lectureId && l.CourseId == courseId, ct)
            ?? throw AppException.NotFound("Lecture not found.");
        if (course.TeacherId != userId && lecture.Status != LectureStatus.Published)
            throw AppException.NotFound("Lecture not found.");
        if (lecture.VideoKey is null)
            throw AppException.NotFound("This lecture has no uploaded video.");
        return (await storage.OpenReadAsync(lecture.VideoKey, ct),
            lecture.VideoContentType ?? UploadValidator.ContentTypeFor(lecture.VideoKey),
            lecture.VideoFileName ?? "lecture-video");
    }

    public async Task<LectureResourceDto> AddLinkResourceAsync(
        Guid teacherId, Guid courseId, Guid lectureId, ResourceLinkRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        await RequireLectureAsync(courseId, lectureId, ct);
        var resource = new LectureResource
        {
            LectureId = lectureId,
            Title = Input.Required(request.Title, "Resource title", 200),
            Type = LectureResourceType.Link,
            Url = Input.Url(request.Url),
            SortOrder = request.SortOrder
        };
        db.LectureResources.Add(resource);
        await db.SaveChangesAsync(ct);
        return ToDto(courseId, resource);
    }

    public async Task<LectureResourceDto> AddFileResourceAsync(
        Guid teacherId, Guid courseId, Guid lectureId, string? title, int sortOrder, IFormFile file, CancellationToken ct = default)
    {
        uploads.Validate(file, UploadKinds.Document);
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        await RequireLectureAsync(courseId, lectureId, ct);
        await using var stream = file.OpenReadStream();
        using var buffer = new MemoryStream();
        await stream.CopyToAsync(buffer, ct);
        var fileBytes = buffer.ToArray();
        var extraction = TextExtractor.Extract(fileBytes, file.FileName);
        var key = await storage.SaveAsync(new MemoryStream(fileBytes), file.FileName, ct);
        var resource = new LectureResource
        {
            LectureId = lectureId,
            Title = Input.OptionalNullable(title, 200) ?? UploadValidator.CleanFileName(file.FileName),
            Type = LectureResourceType.File,
            StorageKey = key,
            FileName = UploadValidator.CleanFileName(file.FileName),
            ContentType = UploadValidator.ContentTypeFor(file.FileName),
            SizeBytes = file.Length,
            SortOrder = sortOrder,
            ExtractedText = extraction.Text,
            ExtractionStatus = !extraction.Supported ? ExtractionStatus.Unsupported
                : extraction.Text is not null ? ExtractionStatus.Extracted : ExtractionStatus.Failed,
            ExtractionError = extraction.Error,
            ExtractedAt = extraction.Text is not null ? DateTime.UtcNow : null
        };
        try
        {
            db.LectureResources.Add(resource);
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            await storage.TryDeleteAsync(key);
            throw;
        }
        return ToDto(courseId, resource);
    }

    public async Task<(Stream Content, string ContentType, string FileName)> OpenResourceAsync(
        Guid userId, Guid courseId, Guid lectureId, Guid resourceId, CancellationToken ct = default)
    {
        var course = await access.RequireCanViewAsync(userId, courseId, ct);
        var lecture = await db.Lectures.AsNoTracking().SingleOrDefaultAsync(l => l.Id == lectureId && l.CourseId == courseId, ct)
            ?? throw AppException.NotFound("Lecture not found.");
        if (course.TeacherId != userId && lecture.Status != LectureStatus.Published)
            throw AppException.NotFound("Lecture not found.");
        var resource = await db.LectureResources.AsNoTracking()
            .SingleOrDefaultAsync(r => r.Id == resourceId && r.LectureId == lectureId, ct)
            ?? throw AppException.NotFound("Resource not found.");
        if (resource.Type != LectureResourceType.File || resource.StorageKey is null)
            throw AppException.BadRequest("This resource is an external link, not a downloadable file.");
        return (await storage.OpenReadAsync(resource.StorageKey, ct),
            resource.ContentType ?? UploadValidator.ContentTypeFor(resource.StorageKey),
            resource.FileName ?? "resource");
    }

    public async Task DeleteResourceAsync(
        Guid teacherId, Guid courseId, Guid lectureId, Guid resourceId, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        await RequireLectureAsync(courseId, lectureId, ct);
        var resource = await db.LectureResources.SingleOrDefaultAsync(r => r.Id == resourceId && r.LectureId == lectureId, ct)
            ?? throw AppException.NotFound("Resource not found.");
        var key = resource.StorageKey;
        db.LectureResources.Remove(resource);
        await db.SaveChangesAsync(ct);
        if (key is not null) await storage.TryDeleteAsync(key);
    }

    public async Task<LectureProgressDto> UpdateProgressAsync(
        Guid studentUserId, Guid courseId, Guid lectureId, LectureProgressRequest request, CancellationToken ct = default)
    {
        var course = await access.RequireCanViewAsync(studentUserId, courseId, ct);
        if (course.TeacherId == studentUserId)
            throw AppException.Forbidden("Lecture progress is recorded for enrolled students.");
        var lecture = await db.Lectures.AsNoTracking()
            .SingleOrDefaultAsync(l => l.Id == lectureId && l.CourseId == courseId && l.Status == LectureStatus.Published, ct)
            ?? throw AppException.NotFound("Lecture not found.");
        var progress = await db.LectureProgress
            .SingleOrDefaultAsync(p => p.LectureId == lecture.Id && p.StudentUserId == studentUserId, ct);
        if (progress is null)
        {
            progress = new LectureProgress { LectureId = lecture.Id, StudentUserId = studentUserId };
            db.LectureProgress.Add(progress);
        }
        progress.IsCompleted = request.IsCompleted;
        progress.WatchSeconds = Math.Max(progress.WatchSeconds, request.WatchSeconds);
        progress.CompletedAt = request.IsCompleted ? progress.CompletedAt ?? DateTime.UtcNow : null;
        await db.SaveChangesAsync(ct);
        return new LectureProgressDto(progress.LectureId, progress.IsCompleted, progress.WatchSeconds, progress.CompletedAt);
    }

    private async Task<Lecture> RequireLectureAsync(Guid courseId, Guid lectureId, CancellationToken ct)
        => await db.Lectures.SingleOrDefaultAsync(l => l.Id == lectureId && l.CourseId == courseId, ct)
            ?? throw AppException.NotFound("Lecture not found.");

    private static void ApplyLectureRequest(Lecture lecture, LectureRequest request)
    {
        lecture.Title = Input.Required(request.Title, "Lecture title", 200);
        lecture.Description = Input.Optional(request.Description, 5000);
        lecture.SortOrder = request.SortOrder;
        lecture.ScheduledAt = Input.Utc(request.ScheduledAt);
        lecture.Status = request.Status;
    }

    private async Task<List<LectureDto>> ToDtosAsync(List<Lecture> lectures, Guid userId, CancellationToken ct)
    {
        if (lectures.Count == 0) return [];
        var lectureIds = lectures.Select(l => l.Id).ToList();
        var resources = await db.LectureResources.AsNoTracking().Where(r => lectureIds.Contains(r.LectureId))
            .OrderBy(r => r.SortOrder).ThenBy(r => r.CreatedAt).ToListAsync(ct);
        var progress = await db.LectureProgress.AsNoTracking()
            .Where(p => p.StudentUserId == userId && lectureIds.Contains(p.LectureId))
            .ToDictionaryAsync(p => p.LectureId, ct);
        var quizzes = await db.Quizzes.AsNoTracking()
            .Where(q => q.LectureId.HasValue && lectureIds.Contains(q.LectureId.Value))
            .ToListAsync(ct);
        var quizIds = quizzes.Select(q => q.Id).ToList();
        var points = await db.QuizQuestions.AsNoTracking().Where(q => quizIds.Contains(q.QuizId))
            .GroupBy(q => q.QuizId).Select(g => new { QuizId = g.Key, Points = g.Sum(q => q.Points) })
            .ToDictionaryAsync(x => x.QuizId, x => x.Points, ct);

        return lectures.Select(lecture =>
        {
            progress.TryGetValue(lecture.Id, out var lectureProgress);
            return new LectureDto(
                lecture.Id, lecture.CourseId, lecture.Title, lecture.Description, lecture.SortOrder,
                lecture.ScheduledAt, lecture.Status, lecture.VideoStatus, lecture.VideoFileName,
                lecture.VideoContentType, lecture.VideoSizeBytes,
                lecture.VideoKey is null ? null : $"/api/courses/{lecture.CourseId}/lectures/{lecture.Id}/video",
                lecture.VideoKey is not null,
                lecture.TranscriptionError,
                lectureProgress?.IsCompleted ?? false, lectureProgress?.WatchSeconds ?? 0,
                resources.Where(r => r.LectureId == lecture.Id).Select(r => ToDto(lecture.CourseId, r)).ToList(),
                quizzes.Where(q => q.LectureId == lecture.Id)
                    .Select(q => new LectureQuizSummaryDto(q.Id, q.Title, q.DueAt, q.DurationMinutes, points.GetValueOrDefault(q.Id)))
                    .ToList(),
                lecture.CreatedAt, lecture.UpdatedAt);
        }).ToList();
    }

    private static TopicDto ToDto(CourseTopic topic)
        => new(topic.Id, topic.CourseId, topic.Name, topic.Description, topic.SortOrder,
            topic.ParentTopicId, topic.Level, topic.Status, topic.ProposedByAi);

    private static LectureResourceDto ToDto(Guid courseId, LectureResource resource)
        => new(resource.Id, resource.LectureId, resource.Title, resource.Type, resource.Url,
            resource.FileName, resource.ContentType, resource.SizeBytes, resource.SortOrder,
            resource.Type == LectureResourceType.File
                ? $"/api/courses/{courseId}/lectures/{resource.LectureId}/resources/{resource.Id}/download"
                : null,
            resource.ExtractionStatus, resource.ExtractionError,
            resource.ExtractedText?.Length ?? 0);
}
