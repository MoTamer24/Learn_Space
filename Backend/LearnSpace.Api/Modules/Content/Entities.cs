namespace LearnSpace.Api.Modules.Content;

public enum LectureStatus { Draft, Published }
/// Single status for the lecture video + transcription pipeline.
/// None = no video, Uploaded = waiting, Transcribing = worker claimed it,
/// Transcribed = segments saved, Failed = see TranscriptionError (manual retry).
public enum LectureVideoStatus { None, Uploaded, Transcribing, Transcribed, Failed }
public enum LectureResourceType { File, Link }
/// RAG indexing state for a transcribed lecture: chunks are created Pending,
/// embedded in the background, then Ready (searchable) or Failed (retryable).
public enum LectureIndexingStatus { None, Pending, Indexing, Ready, Failed }
/// Automatic AI question-pool generation, once per lecture after indexing is
/// Ready. Ready = drafts are in the pool; Failed = see AutoPoolError (the
/// teacher can still generate manually). Never auto-retried in a loop.
public enum LectureAutoPoolStatus { None, Generating, Ready, Failed }
public enum ChunkEmbeddingStatus { Pending, Ready, Failed }
public enum RagChatRole { Student, Assistant }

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
    public LectureIndexingStatus IndexingStatus { get; set; } = LectureIndexingStatus.None;
    public string? IndexingError { get; set; }
    public LectureAutoPoolStatus AutoPoolStatus { get; set; } = LectureAutoPoolStatus.None;
    public string? AutoPoolError { get; set; }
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

/// A searchable piece of a transcript. Segments stay the source of truth;
/// chunks are a rebuildable projection. Embedding is NULL until Ready
/// (never zeros). Dimension is fixed: see RagConstants.EmbeddingDimension.
public class TranscriptChunk
{
    public Guid Id { get; set; }
    public Guid LectureId { get; set; }
    public Guid CourseId { get; set; }
    public int Index { get; set; }
    public double StartSeconds { get; set; }
    public double EndSeconds { get; set; }
    public string Text { get; set; } = "";
    public Pgvector.Vector? Embedding { get; set; }
    public ChunkEmbeddingStatus EmbeddingStatus { get; set; } = ChunkEmbeddingStatus.Pending;
    public string? EmbeddingError { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

/// One RAG chat thread per student+course. Stored for Phase 4 personalization.
public class RagChatSession
{
    public Guid Id { get; set; }
    public Guid CourseId { get; set; }
    public Guid StudentUserId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class RagChatMessage
{
    public Guid Id { get; set; }
    public Guid SessionId { get; set; }
    public RagChatRole Role { get; set; }
    public string Text { get; set; } = "";
    /// JSON array of {chunkId, lectureId, startSeconds, endSeconds} for assistant replies.
    public string CitationsJson { get; set; } = "[]";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
