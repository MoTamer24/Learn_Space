namespace LearnSpace.Api.Modules.Assessments;

public enum AssessmentStatus { Draft, Published }
public enum QuestionType { MultipleChoice, Written }
public enum QuestionSource { Manual, Ai }
public enum QuestionStatus { Draft, Approved, Published, Rejected }
public enum AttemptStatus { InProgress, Submitted, PendingGrading, Graded }
public enum SubmissionStatus { Submitted, Graded }

public class Quiz
{
    public Guid Id { get; set; }
    public Guid CourseId { get; set; }
    public Guid? LectureId { get; set; }
    public Guid? TopicId { get; set; }
    public string Title { get; set; } = "";
    public string Instructions { get; set; } = "";
    public AssessmentStatus Status { get; set; } = AssessmentStatus.Draft;
    public DateTime? DueAt { get; set; }
    public int DurationMinutes { get; set; } = 30;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class QuizQuestion
{
    public Guid Id { get; set; }
    /// Null while the question lives in the teacher-approved pool (AI drafts);
    /// set when assembled into a quiz.
    public Guid? QuizId { get; set; }
    public Guid? CourseId { get; set; }
    public Guid? LectureId { get; set; }
    public double? SourceStartSeconds { get; set; }
    public double? SourceEndSeconds { get; set; }
    public Guid? TopicId { get; set; }
    /// AI-suggested topic name for pool questions, shown to the teacher to
    /// accept (creates/links a CourseTopic) or edit. Null once accepted.
    public string? SuggestedTopic { get; set; }
    public QuestionType Type { get; set; }
    public string Prompt { get; set; } = "";
    public decimal Points { get; set; }
    public string Explanation { get; set; } = "";
    public int SortOrder { get; set; }
    public QuestionSource Source { get; set; } = QuestionSource.Manual;
    public QuestionStatus Status { get; set; } = QuestionStatus.Approved;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class QuizOption
{
    public Guid Id { get; set; }
    public Guid QuestionId { get; set; }
    public string Text { get; set; } = "";
    public bool IsCorrect { get; set; }
    public int SortOrder { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class QuizAttempt
{
    public Guid Id { get; set; }
    public Guid QuizId { get; set; }
    public Guid StudentUserId { get; set; }
    public DateTime StartedAt { get; set; } = DateTime.UtcNow;
    public DateTime DeadlineAt { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public AttemptStatus Status { get; set; } = AttemptStatus.InProgress;
    public decimal? Score { get; set; }
    public string Feedback { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class QuizAnswer
{
    public Guid Id { get; set; }
    public Guid AttemptId { get; set; }
    public Guid? QuestionId { get; set; }
    public Guid? TopicId { get; set; }
    public string QuestionPrompt { get; set; } = "";
    public QuestionType QuestionType { get; set; }
    public decimal Points { get; set; }
    public string Explanation { get; set; } = "";
    public Guid? SelectedOptionId { get; set; }
    public string? SelectedOptionText { get; set; }
    public string? CorrectOptionText { get; set; }
    public bool? IsCorrect { get; set; }
    public string? TextAnswer { get; set; }
    public decimal? AwardedPoints { get; set; }
    public string TeacherNote { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class Assignment
{
    public Guid Id { get; set; }
    public Guid CourseId { get; set; }
    public string Title { get; set; } = "";
    public string Instructions { get; set; } = "";
    public DateTime? DueAt { get; set; }
    public decimal MaxPoints { get; set; } = 20;
    public AssessmentStatus Status { get; set; } = AssessmentStatus.Draft;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class AssignmentSubmission
{
    public Guid Id { get; set; }
    public Guid AssignmentId { get; set; }
    public Guid StudentUserId { get; set; }
    public string StorageKey { get; set; } = "";
    public string FileName { get; set; } = "";
    public string ContentType { get; set; } = "application/octet-stream";
    public long SizeBytes { get; set; }
    public string Note { get; set; } = "";
    public DateTime SubmittedAt { get; set; } = DateTime.UtcNow;
    public bool IsLate { get; set; }
    public SubmissionStatus Status { get; set; } = SubmissionStatus.Submitted;
    public decimal? Score { get; set; }
    public string Feedback { get; set; } = "";
    public DateTime? GradedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public enum InboxItemType { QuizSubmitted, AssignmentSubmitted, HelpRequest }

public class TeacherInboxItem
{
    public Guid Id { get; set; }
    public Guid TeacherUserId { get; set; }
    public Guid StudentUserId { get; set; }
    public Guid CourseId { get; set; }
    public Guid? GroupId { get; set; }
    public InboxItemType Type { get; set; }
    public string Title { get; set; } = "";
    public string Message { get; set; } = "";
    public Guid? QuizId { get; set; }
    public Guid? AssignmentId { get; set; }
    public Guid? AttemptId { get; set; }
    public Guid? SubmissionId { get; set; }
    public Guid? QuestionId { get; set; }
    public Guid? ConversationId { get; set; }
    public bool IsRead { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class Conversation
{
    public Guid Id { get; set; }
    public Guid TeacherUserId { get; set; }
    public Guid StudentUserId { get; set; }
    public Guid CourseId { get; set; }
    public Guid? QuizId { get; set; }
    public Guid? AssignmentId { get; set; }
    public string ContextTitle { get; set; } = "";
    public DateTime LastMessageAt { get; set; } = DateTime.UtcNow;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class ConversationMessage
{
    public Guid Id { get; set; }
    public Guid ConversationId { get; set; }
    public Guid SenderUserId { get; set; }
    public string Body { get; set; } = "";
    public Guid? CourseId { get; set; }
    public Guid? QuizId { get; set; }
    public Guid? AssignmentId { get; set; }
    public string? ContextTitle { get; set; }
    public bool ReadByTeacher { get; set; }
    public bool ReadByStudent { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class AssignmentAttachment
{
    public Guid Id { get; set; }
    public Guid AssignmentId { get; set; }
    public string Title { get; set; } = "";
    public string StorageKey { get; set; } = "";
    public string FileName { get; set; } = "";
    public string ContentType { get; set; } = "application/octet-stream";
    public long SizeBytes { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
