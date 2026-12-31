namespace LearnSpace.Api.Modules.Content;

public enum LectureStatus { Draft, Published }
/// Single status for the lecture video + transcription pipeline.
/// None = no video, Uploaded = waiting, Transcribing = worker claimed it,
/// Transcribed = segments saved, Failed = see TranscriptionError (manual retry).
public enum LectureVideoStatus { None, Uploaded, Transcribing, Transcribed, Failed }
public enum LectureResourceType { File, Link }
public enum ExtractionStatus { None, Extracted, Unsupported, Failed }

public class Lecture
{
    public Guid Id { get; set; }
    public Guid CourseId { get; set; }
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    public int SortOrder { get; set; }
    public DateTime? ScheduledAt { get; set; }
    public LectureStatus Status { get; set; } = LectureStatus.Draft;
    public string? VideoKey { get; set; }
    public string? VideoFileName { get; set; }
    public string? VideoContentType { get; set; }
    public long? VideoSizeBytes { get; set; }
    public LectureVideoStatus VideoStatus { get; set; } = LectureVideoStatus.None;
    public string? TranscriptionError { get; set; }
    public int TranscriptionAttempts { get; set; }
    public string? TranscriptLanguage { get; set; }
    public double? DurationSeconds { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class LectureResource
{
    public Guid Id { get; set; }
    public Guid LectureId { get; set; }
    public string Title { get; set; } = "";
    public LectureResourceType Type { get; set; }
    public string? Url { get; set; }
    public string? StorageKey { get; set; }
    public string? FileName { get; set; }
    public string? ContentType { get; set; }
    public long? SizeBytes { get; set; }
    public int SortOrder { get; set; }
    /// Slide/material text extracted once at upload; question generation reads this.
    public string? ExtractedText { get; set; }
    public ExtractionStatus ExtractionStatus { get; set; } = ExtractionStatus.None;
    public string? ExtractionError { get; set; }
    public DateTime? ExtractedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class LectureProgress
{
    public Guid Id { get; set; }
    public Guid LectureId { get; set; }
    public Guid StudentUserId { get; set; }
    public bool IsCompleted { get; set; }
    public int WatchSeconds { get; set; }
    public DateTime? CompletedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class TranscriptSegment
{
    public Guid Id { get; set; }
    public Guid LectureId { get; set; }
    public int Index { get; set; }
    public double Start { get; set; }
    public double End { get; set; }
    public string Text { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
