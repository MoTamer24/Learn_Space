using LearnSpace.Api.Common;
using LearnSpace.Api.Modules.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LearnSpace.Api.Modules.Assessments;

[ApiController, Route("api"), Authorize]
public class AssessmentsController(QuizService quizzes, QuizPoolService pool, AssignmentService assignments, TeacherWorkspaceService workspace, InboxService inbox, ChatService chat, PasswordConfirmationService passwordConfirmation) : ControllerBase
{
    [HttpGet("courses/{courseId:guid}/quizzes")]
    public Task<List<QuizDto>> CourseQuizzes(Guid courseId, CancellationToken ct)
        => quizzes.ListForCourseAsync(User.GetUserId(), courseId, ct);

    [HttpPost("courses/{courseId:guid}/quizzes"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<ActionResult<QuizDto>> CreateQuiz(Guid courseId, QuizRequest request, CancellationToken ct)
    {
        var quiz = await quizzes.CreateAsync(User.GetUserId(), courseId, request, ct);
        return Created($"/api/quizzes/{quiz.Id}", quiz);
    }

    [HttpGet("quizzes/{quizId:guid}")]
    public Task<QuizDto> Quiz(Guid quizId, CancellationToken ct)
        => quizzes.GetAsync(User.GetUserId(), quizId, ct);

    [HttpPut("quizzes/{quizId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public Task<QuizDto> UpdateQuiz(Guid quizId, QuizRequest request, CancellationToken ct)
        => quizzes.UpdateAsync(User.GetUserId(), quizId, request, ct);

    [HttpDelete("quizzes/{quizId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<IActionResult> DeleteQuiz(Guid quizId, CancellationToken ct)
    {
        await passwordConfirmation.RequireAsync(Request, User.GetUserId());
        await quizzes.DeleteAsync(User.GetUserId(), quizId, ct);
        return NoContent();
    }

    [HttpPost("quizzes/{quizId:guid}/attempts"), Authorize(Roles = AppRoles.Student)]
    public async Task<ActionResult<QuizAttemptDto>> StartAttempt(Guid quizId, CancellationToken ct)
    {
        var attempt = await quizzes.StartAttemptAsync(User.GetUserId(), quizId, ct);
        return Created($"/api/attempts/{attempt.Id}", attempt);
    }

    [HttpGet("attempts/{attemptId:guid}")]
    public Task<QuizAttemptDto> Attempt(Guid attemptId, CancellationToken ct)
        => quizzes.GetAttemptAsync(User.GetUserId(), attemptId, ct);

    [HttpPost("attempts/{attemptId:guid}/answers"), Authorize(Roles = AppRoles.Student)]
    public Task<QuizAttemptDto> SaveAnswers(Guid attemptId, SaveAnswersRequest request, CancellationToken ct)
        => quizzes.SaveAnswersAsync(User.GetUserId(), attemptId, request, ct);

    [HttpPost("quizzes/{quizId:guid}/publish"), Authorize(Roles = AppRoles.Teacher)]
    public Task<QuizDto> PublishQuiz(Guid quizId, CancellationToken ct)
        => quizzes.PublishAsync(User.GetUserId(), quizId, ct);

    [HttpGet("courses/{courseId:guid}/pool/summary"), Authorize(Roles = AppRoles.Teacher)]
    public Task<PoolSummaryDto> PoolSummary(Guid courseId, CancellationToken ct)
        => pool.SummaryAsync(User.GetUserId(), courseId, ct);

    [HttpGet("courses/{courseId:guid}/pool"), Authorize(Roles = AppRoles.Teacher)]
    public Task<List<PoolQuestionDto>> Pool(Guid courseId, [FromQuery] QuestionStatus? status, CancellationToken ct)
        => pool.ListAsync(User.GetUserId(), courseId, status, ct);

    [HttpPost("courses/{courseId:guid}/pool/generate"), Authorize(Roles = AppRoles.Teacher)]
    public Task<GeneratePoolResultDto> GeneratePool(Guid courseId, GeneratePoolRequest request, CancellationToken ct)
        => pool.GenerateAsync(User.GetUserId(), courseId, request, ct);

    [HttpPost("courses/{courseId:guid}/pool/manual"), Authorize(Roles = AppRoles.Teacher)]
    public Task<PoolQuestionDto> ManualPool(Guid courseId, PoolQuestionRequest request, CancellationToken ct)
        => pool.CreateManualAsync(User.GetUserId(), courseId, request, ct);

    [HttpPut("pool/{poolId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public Task<PoolQuestionDto> UpdatePool(Guid poolId, PoolQuestionRequest request, CancellationToken ct)
        => pool.UpdateAsync(User.GetUserId(), poolId, request, ct);

    [HttpPost("pool/{poolId:guid}/approve"), Authorize(Roles = AppRoles.Teacher)]
    public Task<PoolQuestionDto> ApprovePool(Guid poolId, CancellationToken ct)
        => pool.SetStatusAsync(User.GetUserId(), poolId, QuestionStatus.Approved, ct);

    [HttpPost("pool/{poolId:guid}/reject"), Authorize(Roles = AppRoles.Teacher)]
    public Task<PoolQuestionDto> RejectPool(Guid poolId, CancellationToken ct)
        => pool.SetStatusAsync(User.GetUserId(), poolId, QuestionStatus.Rejected, ct);

    [HttpGet("courses/{courseId:guid}/subtopic-proposals"), Authorize(Roles = AppRoles.Teacher)]
    public Task<List<SubtopicProposalDto>> SubtopicProposals(Guid courseId, CancellationToken ct)
        => pool.SubtopicProposalsAsync(User.GetUserId(), courseId, ct);

    [HttpPost("courses/{courseId:guid}/topics/{topicId:guid}/subtopics"), Authorize(Roles = AppRoles.Teacher)]
    public Task<LearnSpace.Api.Modules.Content.TopicDto> CreateSubtopic(
        Guid courseId, Guid topicId, CreateSubtopicRequest request, CancellationToken ct)
        => pool.CreateSubtopicAsync(User.GetUserId(), courseId, topicId, request, ct);

    [HttpPost("topics/{topicId:guid}/approve-subtopic"), Authorize(Roles = AppRoles.Teacher)]
    public Task<LearnSpace.Api.Modules.Content.TopicDto> ApproveSubtopic(
        Guid topicId, ApproveSubtopicRequest request, CancellationToken ct)
        => pool.ApproveSubtopicAsync(User.GetUserId(), topicId, request, ct);

    [HttpPost("topics/{topicId:guid}/reject-subtopic"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<IActionResult> RejectSubtopic(Guid topicId, CancellationToken ct)
    {
        await pool.RejectSubtopicAsync(User.GetUserId(), topicId, ct);
        return NoContent();
    }

    [HttpPost("courses/{courseId:guid}/quiz-builder/preview"), Authorize(Roles = AppRoles.Teacher)]
    public Task<QuizBuilderPreviewDto> BuilderPreview(Guid courseId, QuizBuilderPreviewRequest request, CancellationToken ct)
        => pool.PreviewAsync(User.GetUserId(), courseId, request, ct);

    [HttpPost("courses/{courseId:guid}/quiz-builder/create"), Authorize(Roles = AppRoles.Teacher)]
    public Task<QuizDto> BuilderCreate(Guid courseId, QuizBuilderCreateRequest request, CancellationToken ct)
        => pool.CreateFromPoolAsync(User.GetUserId(), courseId, request, quizzes, ct);

    [HttpPost("attempts/{attemptId:guid}/submit"), Authorize(Roles = AppRoles.Student)]
    public Task<QuizAttemptDto> SubmitAttempt(Guid attemptId, SubmitAttemptRequest request, CancellationToken ct)
        => quizzes.SubmitAttemptAsync(User.GetUserId(), attemptId, request, ct);

    [HttpGet("quizzes/{quizId:guid}/attempts"), Authorize(Roles = AppRoles.Teacher)]
    public Task<List<QuizAttemptDto>> Attempts(Guid quizId, CancellationToken ct)
        => quizzes.ListAttemptsAsync(User.GetUserId(), quizId, ct);

    [HttpPost("attempts/{attemptId:guid}/grade"), Authorize(Roles = AppRoles.Teacher)]
    public Task<QuizAttemptDto> GradeAttempt(Guid attemptId, GradeAttemptRequest request, CancellationToken ct)
        => quizzes.GradeAttemptAsync(User.GetUserId(), attemptId, request, ct);

    [HttpGet("courses/{courseId:guid}/assignments")]
    public Task<List<AssignmentDto>> CourseAssignments(Guid courseId, CancellationToken ct)
        => assignments.ListForCourseAsync(User.GetUserId(), courseId, ct);

    [HttpPost("courses/{courseId:guid}/assignments"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<ActionResult<AssignmentDto>> CreateAssignment(
        Guid courseId, AssignmentRequest request, CancellationToken ct)
    {
        var assignment = await assignments.CreateAsync(User.GetUserId(), courseId, request, ct);
        return Created($"/api/assignments/{assignment.Id}", assignment);
    }

    [HttpPut("assignments/{assignmentId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public Task<AssignmentDto> UpdateAssignment(Guid assignmentId, AssignmentRequest request, CancellationToken ct)
        => assignments.UpdateAsync(User.GetUserId(), assignmentId, request, ct);

    [HttpDelete("assignments/{assignmentId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<IActionResult> DeleteAssignment(Guid assignmentId, CancellationToken ct)
    {
        await passwordConfirmation.RequireAsync(Request, User.GetUserId());
        await assignments.DeleteAsync(User.GetUserId(), assignmentId, ct);
        return NoContent();
    }

    [HttpPost("assignments/{assignmentId:guid}/submission"), Authorize(Roles = AppRoles.Student), Consumes("multipart/form-data")]
    public Task<SubmissionDto> SubmitAssignment(
        Guid assignmentId, [FromForm] string? note, IFormFile file, CancellationToken ct)
        => assignments.SubmitAsync(User.GetUserId(), assignmentId, note, file, ct);

    [HttpGet("assignments/{assignmentId:guid}/submissions"), Authorize(Roles = AppRoles.Teacher)]
    public Task<List<SubmissionDto>> Submissions(Guid assignmentId, CancellationToken ct)
        => assignments.ListSubmissionsAsync(User.GetUserId(), assignmentId, ct);

    [HttpGet("submissions/{submissionId:guid}")]
    public Task<SubmissionDto> Submission(Guid submissionId, CancellationToken ct)
        => assignments.GetSubmissionAsync(User.GetUserId(), submissionId, ct);

    [HttpGet("submissions/{submissionId:guid}/download")]
    public async Task<IActionResult> DownloadSubmission(Guid submissionId, CancellationToken ct)
    {
        var (stream, contentType, fileName) = await assignments.OpenSubmissionAsync(User.GetUserId(), submissionId, ct);
        return File(stream, contentType, fileName);
    }

    [HttpPost("submissions/{submissionId:guid}/grade"), Authorize(Roles = AppRoles.Teacher)]
    public Task<SubmissionDto> GradeSubmission(Guid submissionId, GradeSubmissionRequest request, CancellationToken ct)
        => assignments.GradeAsync(User.GetUserId(), submissionId, request, ct);

    [HttpPost("assignments/{assignmentId:guid}/attachments"), Authorize(Roles = AppRoles.Teacher), Consumes("multipart/form-data")]
    public Task<AssignmentAttachmentDto> AddAssignmentAttachment(
        Guid assignmentId, [FromForm] string? title, IFormFile file, CancellationToken ct)
        => assignments.AddAttachmentAsync(User.GetUserId(), assignmentId, title, file, ct);

    [HttpDelete("assignments/{assignmentId:guid}/attachments/{attachmentId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<IActionResult> DeleteAssignmentAttachment(
        Guid assignmentId, Guid attachmentId, CancellationToken ct)
    {
        await passwordConfirmation.RequireAsync(Request, User.GetUserId());
        await assignments.DeleteAttachmentAsync(User.GetUserId(), assignmentId, attachmentId, ct);
        return NoContent();
    }

    [HttpGet("assignment-attachments/{attachmentId:guid}/download")]
    public async Task<IActionResult> DownloadAssignmentAttachment(Guid attachmentId, CancellationToken ct)
    {
        var (stream, contentType, fileName) =
            await assignments.OpenAttachmentAsync(User.GetUserId(), attachmentId, ct);
        return File(stream, contentType, fileName);
    }

    [HttpGet("teacher/quizzes"), Authorize(Roles = AppRoles.Teacher)]
    public Task<List<TeacherQuizSummaryDto>> TeacherQuizzes(CancellationToken ct)
        => workspace.QuizzesAsync(User.GetUserId(), ct);

    [HttpGet("teacher/quizzes/{quizId:guid}/analytics"), Authorize(Roles = AppRoles.Teacher)]
    public Task<QuizAnalyticsDto> QuizAnalytics(Guid quizId, CancellationToken ct)
        => workspace.QuizAnalyticsAsync(User.GetUserId(), quizId, ct);

    [HttpGet("teacher/assignments"), Authorize(Roles = AppRoles.Teacher)]
    public Task<List<TeacherAssignmentSummaryDto>> TeacherAssignments(CancellationToken ct)
        => workspace.AssignmentsAsync(User.GetUserId(), ct);

    [HttpGet("teacher/assignments/{assignmentId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public Task<AssignmentDetailDto> TeacherAssignment(Guid assignmentId, CancellationToken ct)
        => workspace.AssignmentDetailAsync(User.GetUserId(), assignmentId, ct);

    [HttpGet("teacher/inbox"), Authorize(Roles = AppRoles.Teacher)]
    public Task<List<InboxItemDto>> Inbox(CancellationToken ct)
        => inbox.ListAsync(User.GetUserId(), ct);

    [HttpPost("teacher/inbox/{itemId:guid}/read"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<IActionResult> MarkInboxRead(Guid itemId, CancellationToken ct)
    {
        await inbox.MarkReadAsync(User.GetUserId(), itemId, ct);
        return NoContent();
    }

    [HttpPost("teacher/inbox/read-all"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<IActionResult> MarkAllInboxRead(CancellationToken ct)
    {
        await inbox.MarkAllReadAsync(User.GetUserId(), ct);
        return NoContent();
    }

    [HttpPost("quizzes/{quizId:guid}/help"), Authorize(Roles = AppRoles.Student)]
    public Task<InboxItemDto> HelpOnQuiz(Guid quizId, HelpRequest request, CancellationToken ct)
        => inbox.HelpOnQuizAsync(User.GetUserId(), quizId, request, ct);

    [HttpPost("assignments/{assignmentId:guid}/help"), Authorize(Roles = AppRoles.Student)]
    public Task<InboxItemDto> HelpOnAssignment(Guid assignmentId, HelpRequest request, CancellationToken ct)
        => inbox.HelpOnAssignmentAsync(User.GetUserId(), assignmentId, request, ct);

    [HttpGet("conversations")]
    public Task<List<ConversationDto>> Conversations(CancellationToken ct)
        => chat.ListAsync(User.GetUserId(), ct);

    [HttpPost("conversations")]
    public Task<ConversationDetailDto> StartConversation(StartConversationRequest request, CancellationToken ct)
        => chat.StartAsync(User.GetUserId(), request, ct);

    [HttpGet("conversations/{conversationId:guid}")]
    public Task<ConversationDetailDto> Conversation(Guid conversationId, CancellationToken ct)
        => chat.GetAsync(User.GetUserId(), conversationId, ct);

    [HttpPost("conversations/{conversationId:guid}/messages")]
    public Task<ConversationMessageDto> SendMessage(
        Guid conversationId, SendMessageRequest request, CancellationToken ct)
        => chat.SendAsync(User.GetUserId(), conversationId, request, ct);
}

[ApiController, Route("api"), Authorize]
public class LearningController(LearningService learning) : ControllerBase
{
    [HttpGet("learning/todo"), Authorize(Roles = AppRoles.Student)]
    public Task<List<TodoItemDto>> Todo(CancellationToken ct)
        => learning.TodoAsync(User.GetUserId(), ct);

    [HttpGet("learning/grades"), Authorize(Roles = AppRoles.Student)]
    public Task<GradesDto> Grades(CancellationToken ct)
        => learning.GradesAsync(User.GetUserId(), ct);

    [HttpGet("dashboard/student"), Authorize(Roles = AppRoles.Student)]
    public Task<StudentDashboardDto> StudentDashboard(CancellationToken ct)
        => learning.StudentDashboardAsync(User.GetUserId(), ct);

    [HttpGet("dashboard/teacher"), Authorize(Roles = AppRoles.Teacher)]
    public Task<TeacherDashboardDto> TeacherDashboard(CancellationToken ct)
        => learning.TeacherDashboardAsync(User.GetUserId(), ct);
}
