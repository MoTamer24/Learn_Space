using System.ComponentModel.DataAnnotations;
using LearnSpace.Api.Modules.Catalog;

namespace LearnSpace.Api.Modules.Content;

public record TopicRequest(
    [param: Required, StringLength(160)] string Name,
    [param: StringLength(1000)] string? Description = null,
    int SortOrder = 0);

public record TopicDto(Guid Id, Guid CourseId, string Name, string Description, int SortOrder,
    Guid? ParentTopicId = null, int Level = 1, TopicStatus Status = TopicStatus.Approved, bool ProposedByAi = false);

public record LectureRequest(
    [param: Required, StringLength(200)] string Title,
    [param: StringLength(5000)] string? Description = null,
    int SortOrder = 0,
    DateTime? ScheduledAt = null,
    LectureStatus Status = LectureStatus.Draft);

public record LectureResourceDto(
    Guid Id,
    Guid LectureId,
    string Title,
    LectureResourceType Type,
    string? Url,
    string? FileName,
    string? ContentType,
    long? SizeBytes,
    int SortOrder,
    string? DownloadUrl,
    ExtractionStatus ExtractionStatus = ExtractionStatus.None,
    string? ExtractionError = null,
    int ExtractedTextLength = 0);

public record LectureQuizSummaryDto(Guid Id, string Title, DateTime? DueAt, int DurationMinutes, decimal TotalPoints);

public record LectureDto(
    Guid Id,
    Guid CourseId,
    string Title,
    string Description,
    int SortOrder,
    DateTime? ScheduledAt,
    LectureStatus Status,
    LectureVideoStatus VideoStatus,
    string? VideoFileName,
    string? VideoContentType,
    long? VideoSizeBytes,
    string? VideoUrl,
    bool HasVideo,
    string? TranscriptionError,
    bool IsCompleted,
    int WatchSeconds,
    List<LectureResourceDto> Resources,
    List<LectureQuizSummaryDto> Quizzes,
    DateTime CreatedAt,
    DateTime UpdatedAt);

public record ResourceLinkRequest(
    [param: Required, StringLength(200)] string Title,
    [param: Required, StringLength(2048)] string Url,
    int SortOrder = 0);

public record LectureProgressRequest(bool IsCompleted, [param: Range(0, 10000000)] int WatchSeconds);
public record LectureProgressDto(Guid LectureId, bool IsCompleted, int WatchSeconds, DateTime? CompletedAt);

public record TranscriptionStatusDto(
    Guid LectureId, LectureVideoStatus Status, string? Error, int Attempts,
    string? Language, double? DurationSeconds, int SegmentCount);

public record TranscriptSegmentDto(int Index, double Start, double End, string Text);

public record TranscriptDto(
    Guid LectureId, LectureVideoStatus Status, string? Error,
    string? Language, double? DurationSeconds, List<TranscriptSegmentDto> Segments);

public record SignedVideoUrlDto(string Url, DateTime ExpiresAt);
