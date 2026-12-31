using System.ComponentModel.DataAnnotations;

namespace LearnSpace.Api.Modules.Assessments;

public record PoolOptionDto(Guid Id, string Text, bool IsCorrect, int SortOrder);

public record PoolQuestionDto(
    Guid Id, Guid CourseId, Guid? LectureId, Guid? TopicId, string? TopicName,
    Guid? SubtopicId, string? SubtopicName, string Prompt, decimal Points,
    string Explanation, string SourceReference, string DetailTag,
    QuestionDifficulty Difficulty, QuestionSource Source, QuestionStatus Status,
    bool IsFake, List<PoolOptionDto> Options, DateTime CreatedAt);

public record PoolSummaryDto(int Approved, int Draft, int Rejected, int PendingSubtopics);

public record GeneratePoolRequest(
    Guid LectureId,
    [param: StringLength(5000)] string? Objectives = null,
    [param: Range(1, 20)] int Count = 5,
    Guid? TopicId = null,
    [param: StringLength(2000)] string? Prompt = null);

public record GeneratePoolResultDto(List<PoolQuestionDto> Questions, bool IsFake, string Provider, string Message);

public record PoolQuestionRequest(
    Guid? LectureId,
    Guid? TopicId,
    Guid? SubtopicId,
    [param: Required, StringLength(5000)] string Prompt,
    [param: Range(0.01, 10000)] decimal Points = 1,
    [param: StringLength(5000)] string? Explanation = null,
    [param: StringLength(1000)] string? SourceReference = null,
    [param: StringLength(160)] string? DetailTag = null,
    QuestionDifficulty Difficulty = QuestionDifficulty.Medium,
    List<QuizOptionRequest>? Options = null);

public record SubtopicProposalDto(Guid Id, Guid ParentTopicId, string ParentName, string Name, bool ProposedByAi, DateTime CreatedAt);

public record ApproveSubtopicRequest(Guid? MergeIntoId = null);

public record CreateSubtopicRequest(
    [param: Required, StringLength(160)] string Name,
    [param: StringLength(1000)] string? Description = null);

public record QuizBuilderPreviewRequest(
    Guid? LectureId = null,
    List<Guid>? TopicIds = null,
    List<Guid>? SubtopicIds = null,
    [param: Range(1, 100)] int Count = 10,
    QuestionDifficulty? Difficulty = null,
    [param: StringLength(2000)] string? Prompt = null,
    List<Guid>? ExcludeIds = null);

public record QuizBuilderPreviewDto(List<PoolQuestionDto> Selected, int ApprovedAvailable, string Message);

public record QuizBuilderCreateRequest(
    [param: Required, StringLength(200)] string Title,
    [param: StringLength(5000)] string? Instructions = null,
    Guid? LectureId = null,
    DateTime? OpensAt = null,
    DateTime? ClosesAt = null,
    [param: Range(1, 1440)] int DurationMinutes = 30,
    List<Guid>? PoolItemIds = null,
    bool Publish = false);

public record SaveAnswersRequest(List<SubmitAnswerRequest>? Answers = null);
