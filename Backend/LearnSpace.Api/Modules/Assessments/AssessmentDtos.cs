using System.ComponentModel.DataAnnotations;
using LearnSpace.Api.Modules.Catalog;
using LearnSpace.Api.Modules.Groups;

namespace LearnSpace.Api.Modules.Assessments;

public record QuizOptionRequest(
    [param: Required, StringLength(2000)] string Text,
    bool IsCorrect);

public record QuizQuestionRequest(
    Guid? TopicId,
    QuestionType Type,
    [param: Required, StringLength(5000)] string Prompt,
    [param: Range(0.01, 10000)] decimal Points,
    [param: StringLength(5000)] string? Explanation = null,
    List<QuizOptionRequest>? Options = null);

public record QuizRequest(
    Guid? LectureId,
    Guid? TopicId,
    [param: Required, StringLength(200)] string Title,
    [param: StringLength(5000)] string? Instructions = null,
    DateTime? DueAt = null,
    [param: Range(1, 1440)] int DurationMinutes = 30,
    AssessmentStatus Status = AssessmentStatus.Draft,
    List<QuizQuestionRequest>? Questions = null,
    DateTime? OpensAt = null,
    DateTime? ClosesAt = null);

public record QuizOptionDto(Guid Id, string Text, bool? IsCorrect, int SortOrder);

public record QuizQuestionDto(
    Guid Id,
    Guid? TopicId,
    string? TopicName,
    QuestionType Type,
    string Prompt,
    decimal Points,
    string Explanation,
    int SortOrder,
    QuestionSource Source,
    QuestionStatus Status,
    List<QuizOptionDto> Options);

public record AttemptSummaryDto(
    Guid Id,
    AttemptStatus Status,
    DateTime StartedAt,
    DateTime DeadlineAt,
    DateTime? SubmittedAt,
    decimal? Score);

public record QuizDto(
    Guid Id,
    Guid CourseId,
    string CourseTitle,
    Guid? LectureId,
    string? LectureTitle,
    Guid? TopicId,
    string? TopicName,
    string Title,
    string Instructions,
    AssessmentStatus Status,
    DateTime? DueAt,
    int DurationMinutes,
    decimal TotalPoints,
    int QuestionCount,
    int AttemptCount,
    AttemptSummaryDto? MyAttempt,
    List<QuizQuestionDto> Questions,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    DateTime? OpensAt = null,
    DateTime? ClosesAt = null,
    DateTime? PublishedAt = null);

public record SubmitAnswerRequest(
    Guid QuestionId,
    Guid? SelectedOptionId = null,
    [param: StringLength(10000)] string? TextAnswer = null);

public record SubmitAttemptRequest(List<SubmitAnswerRequest>? Answers = null);

public record AttemptAnswerDto(
    Guid Id,
    Guid? QuestionId,
    Guid? TopicId,
    string? TopicName,
    string Prompt,
    QuestionType Type,
    decimal Points,
    string Explanation,
    List<QuizOptionDto> Options,
    Guid? SelectedOptionId,
    string? SelectedOptionText,
    string? CorrectOptionText,
    bool? IsCorrect,
    string? TextAnswer,
    decimal? AwardedPoints,
    string TeacherNote);

public record QuizAttemptDto(
    Guid Id,
    Guid QuizId,
    Guid CourseId,
    string CourseTitle,
    string QuizTitle,
    Guid StudentUserId,
    string StudentName,
    string StudentEmail,
    AttemptStatus Status,
    DateTime StartedAt,
    DateTime DeadlineAt,
    DateTime? SubmittedAt,
    decimal? Score,
    decimal TotalPoints,
    string Feedback,
    List<AttemptAnswerDto> Answers);

public record GradeAnswerRequest(
    Guid AnswerId,
    [param: Range(0, 10000)] decimal AwardedPoints,
    [param: StringLength(5000)] string? TeacherNote = null);

public record GradeAttemptRequest(
    [param: StringLength(5000)] string? Feedback = null,
    List<GradeAnswerRequest>? Answers = null);

public record AssignmentRequest(
    [param: Required, StringLength(200)] string Title,
    [param: StringLength(5000)] string? Instructions = null,
    DateTime? DueAt = null,
    [param: Range(0.01, 10000)] decimal MaxPoints = 20,
    AssessmentStatus Status = AssessmentStatus.Draft);

public record SubmissionDto(
    Guid Id,
    Guid AssignmentId,
    Guid CourseId,
    string CourseTitle,
    string AssignmentTitle,
    Guid StudentUserId,
    string StudentName,
    string StudentEmail,
    string FileName,
    string ContentType,
    long SizeBytes,
    string Note,
    DateTime SubmittedAt,
    bool IsLate,
    SubmissionStatus Status,
    decimal? Score,
    decimal MaxPoints,
    string Feedback,
    DateTime? GradedAt,
    string DownloadUrl,
    string? GroupName = null);

public record AssignmentAttachmentDto(
    Guid Id,
    Guid AssignmentId,
    string Title,
    string FileName,
    string ContentType,
    long SizeBytes,
    string DownloadUrl,
    DateTime CreatedAt);

public record AssignmentDto(
    Guid Id,
    Guid CourseId,
    string CourseTitle,
    string Title,
    string Instructions,
    DateTime? DueAt,
    decimal MaxPoints,
    AssessmentStatus Status,
    int SubmissionCount,
    SubmissionDto? MySubmission,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    List<AssignmentAttachmentDto>? Attachments = null);

public record GradeSubmissionRequest(
    [param: Range(0, 10000)] decimal Score,
    [param: StringLength(5000)] string? Feedback = null);

public record TodoItemDto(
    Guid Id,
    string Type,
    Guid CourseId,
    string CourseTitle,
    string Title,
    DateTime? DueAt,
    string Status,
    decimal? Score,
    decimal MaxPoints);

public record GradeItemDto(
    Guid Id,
    string Type,
    string Title,
    string Status,
    decimal? Score,
    decimal MaxPoints,
    string Feedback,
    DateTime? CompletedAt);

public record CourseGradesDto(
    Guid CourseId,
    string CourseTitle,
    decimal? Percent,
    List<GradeItemDto> Items);

public record GradesDto(decimal? OverallPercent, List<CourseGradesDto> Courses);

public record WeeklyScheduleDto(
    Guid CourseId,
    string CourseTitle,
    Guid GroupId,
    string GroupName,
    DayOfWeek DayOfWeek,
    TimeOnly StartTime,
    TimeOnly EndTime);

public record StudentDashboardDto(
    int EnrolledCourseCount,
    int CompletedLectureCount,
    int UpcomingWorkCount,
    List<CourseDto> Courses,
    List<TodoItemDto> Upcoming,
    List<WeeklyScheduleDto> WeeklySchedule);

public record TeacherDashboardDto(
    int CourseCount,
    int EnrolledStudentCount,
    int WaitingForGradingCount,
    List<CourseDto> Courses,
    List<TodoItemDto> UpcomingGrading,
    List<WeeklyScheduleDto> WeeklySchedule,
    List<ClassSessionDto> Sessions);
