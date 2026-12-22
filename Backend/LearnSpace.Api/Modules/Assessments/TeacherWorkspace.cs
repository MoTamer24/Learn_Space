using System.ComponentModel.DataAnnotations;
using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Enrollments;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Assessments;

public record HelpRequest(
    [param: Required, StringLength(2000)] string Message,
    Guid? QuestionId = null);

public record InboxItemDto(
    Guid Id, string Type, string Title, string Message,
    Guid CourseId, string CourseTitle, string? GroupName,
    Guid StudentUserId, string StudentName,
    Guid? QuizId, Guid? AssignmentId, Guid? AttemptId, Guid? SubmissionId, Guid? QuestionId,
    bool IsRead, DateTime CreatedAt, Guid? ConversationId = null);

public record TeacherQuizSummaryDto(
    Guid Id, Guid CourseId, string CourseTitle, string Title, AssessmentStatus Status,
    DateTime? DueAt, int DurationMinutes, decimal TotalPoints, int QuestionCount,
    int AttemptCount, int SubmittedCount, decimal? AveragePercent);

public record ScoreBucketDto(string Label, int Count);
public record QuestionOptionAnalyticsDto(Guid Id, string Text, bool IsCorrect, int SelectedCount, decimal SelectedPercent);
public record QuestionAnalyticsDto(
    Guid QuestionId, string Prompt, string? TopicName, decimal Points,
    int AnsweredCount, int CorrectCount, decimal CorrectPercent,
    List<QuestionOptionAnalyticsDto> Options);
public record QuizStudentResultDto(
    Guid AttemptId, Guid StudentUserId, string StudentName, string StudentEmail, string? GroupName,
    AttemptStatus Status, DateTime StartedAt, DateTime? SubmittedAt,
    decimal? Score, decimal TotalPoints, decimal? Percent);
public record QuizAnalyticsDto(
    QuizDto Quiz, int EnrolledCount, int AttemptCount, int SubmittedCount,
    decimal CompletionPercent, decimal? AverageScore, decimal? AveragePercent,
    decimal? MedianPercent, decimal? HighestPercent, decimal? LowestPercent,
    List<ScoreBucketDto> Distribution, List<QuestionAnalyticsDto> Questions,
    List<QuizStudentResultDto> Students);

public record TeacherAssignmentSummaryDto(
    Guid Id, Guid CourseId, string CourseTitle, string Title, AssessmentStatus Status,
    DateTime? DueAt, decimal MaxPoints, int EnrolledCount, int SubmittedCount, int GradedCount);
public record AssignmentDetailDto(
    AssignmentDto Assignment, int EnrolledCount, int SubmittedCount, int GradedCount,
    List<SubmissionDto> Submissions);

public class InboxService(AppDbContext db, EnrollmentService access, ChatService chat)
{
    public async Task NotifyQuizSubmittedAsync(QuizAttempt attempt, CancellationToken ct = default)
    {
        if (await db.TeacherInboxItems.AnyAsync(i => i.AttemptId == attempt.Id
                && i.Type == InboxItemType.QuizSubmitted, ct)) return;
        var quiz = await db.Quizzes.AsNoTracking().SingleAsync(q => q.Id == attempt.QuizId, ct);
        var course = await access.RequireCourseAsync(quiz.CourseId, ct);
        var (studentName, group) = await StudentContextAsync(attempt.StudentUserId, course.Id, ct);
        var total = await db.QuizAnswers.AsNoTracking().Where(a => a.AttemptId == attempt.Id)
            .SumAsync(a => (decimal?)a.Points, ct) ?? 0;
        db.TeacherInboxItems.Add(new TeacherInboxItem
        {
            TeacherUserId = course.TeacherId, StudentUserId = attempt.StudentUserId,
            CourseId = course.Id, GroupId = group?.Id, Type = InboxItemType.QuizSubmitted,
            Title = $"{studentName} submitted {quiz.Title}",
            Message = attempt.Score.HasValue
                ? $"Score {attempt.Score:0.##} / {total:0.##} in {course.Title}."
                : $"Submitted in {course.Title}.",
            QuizId = quiz.Id, AttemptId = attempt.Id
        });
        await db.SaveChangesAsync(ct);
    }

    public async Task NotifyAssignmentSubmittedAsync(AssignmentSubmission submission, CancellationToken ct = default)
    {
        var assignment = await db.Assignments.AsNoTracking()
            .SingleAsync(a => a.Id == submission.AssignmentId, ct);
        var course = await access.RequireCourseAsync(assignment.CourseId, ct);
        var (studentName, group) = await StudentContextAsync(submission.StudentUserId, course.Id, ct);
        db.TeacherInboxItems.Add(new TeacherInboxItem
        {
            TeacherUserId = course.TeacherId, StudentUserId = submission.StudentUserId,
            CourseId = course.Id, GroupId = group?.Id, Type = InboxItemType.AssignmentSubmitted,
            Title = $"{studentName} submitted {assignment.Title}",
            Message = $"{submission.FileName} in {course.Title}{(submission.IsLate ? " (late)" : "")}.",
            AssignmentId = assignment.Id, SubmissionId = submission.Id
        });
        await db.SaveChangesAsync(ct);
    }

    public async Task<InboxItemDto> HelpOnQuizAsync(
        Guid studentUserId, Guid quizId, HelpRequest request, CancellationToken ct = default)
    {
        var quiz = await db.Quizzes.AsNoTracking().SingleOrDefaultAsync(q => q.Id == quizId, ct)
            ?? throw AppException.NotFound("Quiz not found.");
        var course = await access.RequireCanViewAsync(studentUserId, quiz.CourseId, ct);
        if (course.TeacherId == studentUserId)
            throw AppException.Forbidden("Teachers cannot send help notes on their own quiz.");
        string? prompt = null;
        if (request.QuestionId.HasValue)
        {
            prompt = await db.QuizQuestions.AsNoTracking()
                .Where(q => q.Id == request.QuestionId.Value && q.QuizId == quizId)
                .Select(q => q.Prompt).SingleOrDefaultAsync(ct)
                ?? throw AppException.NotFound("Question not found in this quiz.");
        }
        var attempt = await db.QuizAttempts.AsNoTracking()
            .SingleOrDefaultAsync(a => a.QuizId == quizId && a.StudentUserId == studentUserId, ct);
        return await AddHelpAsync(studentUserId, course.Id, course.TeacherId,
            $"Needs help with {quiz.Title}",
            prompt is null ? Input.Required(request.Message, "Message", 2000)
                : $"Question: {prompt}\n{Input.Required(request.Message, "Message", 2000)}",
            quizId: quizId, attemptId: attempt?.Id, questionId: request.QuestionId, ct: ct);
    }

    public async Task<InboxItemDto> HelpOnAssignmentAsync(
        Guid studentUserId, Guid assignmentId, HelpRequest request, CancellationToken ct = default)
    {
        var assignment = await db.Assignments.AsNoTracking()
            .SingleOrDefaultAsync(a => a.Id == assignmentId, ct)
            ?? throw AppException.NotFound("Assignment not found.");
        var course = await access.RequireCanViewAsync(studentUserId, assignment.CourseId, ct);
        if (course.TeacherId == studentUserId)
            throw AppException.Forbidden("Teachers cannot send help notes on their own assignment.");
        var submission = await db.AssignmentSubmissions.AsNoTracking()
            .SingleOrDefaultAsync(s => s.AssignmentId == assignmentId && s.StudentUserId == studentUserId, ct);
        return await AddHelpAsync(studentUserId, course.Id, course.TeacherId,
            $"Needs help with {assignment.Title}",
            Input.Required(request.Message, "Message", 2000),
            assignmentId: assignmentId, submissionId: submission?.Id, ct: ct);
    }

    public async Task<List<InboxItemDto>> ListAsync(Guid teacherId, CancellationToken ct = default)
    {
        var items = await db.TeacherInboxItems.AsNoTracking()
            .Where(i => i.TeacherUserId == teacherId)
            .OrderByDescending(i => i.CreatedAt).Take(100).ToListAsync(ct);
        return await ToDtosAsync(items, ct);
    }

    public async Task MarkReadAsync(Guid teacherId, Guid itemId, CancellationToken ct = default)
    {
        var item = await db.TeacherInboxItems
            .SingleOrDefaultAsync(i => i.Id == itemId && i.TeacherUserId == teacherId, ct)
            ?? throw AppException.NotFound("Inbox item not found.");
        item.IsRead = true;
        await db.SaveChangesAsync(ct);
    }

    public async Task MarkAllReadAsync(Guid teacherId, CancellationToken ct = default)
    {
        var items = await db.TeacherInboxItems
            .Where(i => i.TeacherUserId == teacherId && !i.IsRead).ToListAsync(ct);
        foreach (var item in items) item.IsRead = true;
        await db.SaveChangesAsync(ct);
    }

    private async Task<InboxItemDto> AddHelpAsync(
        Guid studentUserId, Guid courseId, Guid teacherId, string title, string message,
        Guid? quizId = null, Guid? assignmentId = null, Guid? attemptId = null,
        Guid? submissionId = null, Guid? questionId = null, CancellationToken ct = default)
    {
        var (studentName, group) = await StudentContextAsync(studentUserId, courseId, ct);
        var conversation = await chat.OpenOrCreateAsync(
            teacherId, studentUserId, courseId, quizId, assignmentId, title, message, senderIsTeacher: false, ct);
        var item = new TeacherInboxItem
        {
            TeacherUserId = teacherId, StudentUserId = studentUserId, CourseId = courseId,
            GroupId = group?.Id, Type = InboxItemType.HelpRequest,
            Title = $"{studentName}: {title}", Message = message,
            QuizId = quizId, AssignmentId = assignmentId, AttemptId = attemptId,
            SubmissionId = submissionId, QuestionId = questionId,
            ConversationId = conversation.Id
        };
        db.TeacherInboxItems.Add(item);
        await db.SaveChangesAsync(ct);
        return (await ToDtosAsync([item], ct))[0];
    }

    private async Task<(string Name, Modules.Groups.StudyGroup? Group)> StudentContextAsync(
        Guid studentUserId, Guid courseId, CancellationToken ct)
    {
        var name = await db.Users.AsNoTracking().Where(u => u.Id == studentUserId)
            .Select(u => u.DisplayName).SingleOrDefaultAsync(ct) ?? "Student";
        var groupId = await db.Enrollments.AsNoTracking()
            .Where(e => e.CourseId == courseId && e.StudentUserId == studentUserId)
            .Select(e => (Guid?)e.GroupId).SingleOrDefaultAsync(ct);
        var group = groupId.HasValue
            ? await db.StudyGroups.AsNoTracking().SingleOrDefaultAsync(g => g.Id == groupId.Value, ct)
            : null;
        return (name, group);
    }

    private async Task<List<InboxItemDto>> ToDtosAsync(List<TeacherInboxItem> items, CancellationToken ct)
    {
        if (items.Count == 0) return [];
        var courseIds = items.Select(i => i.CourseId).Distinct().ToList();
        var courses = await db.Courses.AsNoTracking().Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.Title, ct);
        var groupIds = items.Where(i => i.GroupId.HasValue).Select(i => i.GroupId!.Value).Distinct().ToList();
        var groups = await db.StudyGroups.AsNoTracking().Where(g => groupIds.Contains(g.Id))
            .ToDictionaryAsync(g => g.Id, g => g.Name, ct);
        var studentIds = items.Select(i => i.StudentUserId).Distinct().ToList();
        var students = await db.Users.AsNoTracking().Where(u => studentIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.DisplayName, ct);
        return items.Select(i => new InboxItemDto(
            i.Id, i.Type.ToString(), i.Title, i.Message, i.CourseId,
            courses.GetValueOrDefault(i.CourseId, ""),
            i.GroupId.HasValue ? groups.GetValueOrDefault(i.GroupId.Value) : null,
            i.StudentUserId, students.GetValueOrDefault(i.StudentUserId, ""),
            i.QuizId, i.AssignmentId, i.AttemptId, i.SubmissionId, i.QuestionId,
            i.IsRead, i.CreatedAt, i.ConversationId)).ToList();
    }
}

public class TeacherWorkspaceService(
    AppDbContext db, EnrollmentService access, QuizService quizzes, AssignmentService assignments)
{
    public async Task<List<TeacherQuizSummaryDto>> QuizzesAsync(Guid teacherId, CancellationToken ct = default)
    {
        var courseIds = await TeacherCourseIdsAsync(teacherId, ct);
        var quizList = await db.Quizzes.AsNoTracking().Where(q => courseIds.Contains(q.CourseId))
            .OrderByDescending(q => q.CreatedAt).ToListAsync(ct);
        var titles = await CourseTitlesAsync(courseIds, ct);
        var result = new List<TeacherQuizSummaryDto>();
        foreach (var quiz in quizList)
        {
            var questions = await db.QuizQuestions.AsNoTracking().Where(q => q.QuizId == quiz.Id).ToListAsync(ct);
            var attempts = await db.QuizAttempts.AsNoTracking().Where(a => a.QuizId == quiz.Id).ToListAsync(ct);
            var total = questions.Sum(q => q.Points);
            var submitted = attempts.Where(a => a.SubmittedAt.HasValue && a.Score.HasValue).ToList();
            result.Add(new TeacherQuizSummaryDto(
                quiz.Id, quiz.CourseId, titles.GetValueOrDefault(quiz.CourseId, ""), quiz.Title,
                quiz.Status, quiz.DueAt, quiz.DurationMinutes, total, questions.Count,
                attempts.Count, submitted.Count,
                submitted.Count > 0 && total > 0
                    ? Math.Round(submitted.Average(a => a.Score!.Value) / total * 100, 1) : null));
        }
        return result;
    }

    public async Task<QuizAnalyticsDto> QuizAnalyticsAsync(Guid teacherId, Guid quizId, CancellationToken ct = default)
    {
        var quizDto = await quizzes.GetAsync(teacherId, quizId, ct);
        var quiz = await db.Quizzes.AsNoTracking().SingleAsync(q => q.Id == quizId, ct);
        await access.RequireOwnerAsync(teacherId, quiz.CourseId, ct);
        var attempts = await db.QuizAttempts.AsNoTracking().Where(a => a.QuizId == quizId)
            .OrderByDescending(a => a.SubmittedAt).ToListAsync(ct);
        var submitted = attempts.Where(a => a.SubmittedAt.HasValue && a.Score.HasValue).ToList();
        var total = quizDto.TotalPoints;
        var percents = submitted.Select(a => total > 0 ? a.Score!.Value / total * 100 : 0)
            .OrderBy(x => x).ToList();
        var enrolled = await db.Enrollments.CountAsync(
            e => e.CourseId == quiz.CourseId && e.Status == EnrollmentStatus.Active, ct);

        var answers = await db.QuizAnswers.AsNoTracking()
            .Where(a => attempts.Select(x => x.Id).Contains(a.AttemptId)).ToListAsync(ct);
        var questions = await db.QuizQuestions.AsNoTracking().Where(q => q.QuizId == quizId)
            .OrderBy(q => q.SortOrder).ToListAsync(ct);
        var options = await db.QuizOptions.AsNoTracking()
            .Where(o => questions.Select(q => q.Id).Contains(o.QuestionId))
            .OrderBy(o => o.SortOrder).ToListAsync(ct);
        var topicIds = questions.Where(q => q.TopicId.HasValue).Select(q => q.TopicId!.Value).Distinct().ToList();
        var topics = await db.CourseTopics.AsNoTracking().Where(t => topicIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, t => t.Name, ct);

        var questionAnalytics = questions.Select(question =>
        {
            var qAnswers = answers.Where(a => a.QuestionId == question.Id && a.SelectedOptionId.HasValue).ToList();
            var correct = qAnswers.Count(a => a.IsCorrect == true);
            return new QuestionAnalyticsDto(
                question.Id, question.Prompt,
                question.TopicId.HasValue ? topics.GetValueOrDefault(question.TopicId.Value) : null,
                question.Points, qAnswers.Count, correct,
                qAnswers.Count > 0 ? Math.Round((decimal)correct / qAnswers.Count * 100, 1) : 0,
                options.Where(o => o.QuestionId == question.Id).Select(option =>
                {
                    var selected = qAnswers.Count(a => a.SelectedOptionId == option.Id);
                    return new QuestionOptionAnalyticsDto(
                        option.Id, option.Text, option.IsCorrect, selected,
                        qAnswers.Count > 0 ? Math.Round((decimal)selected / qAnswers.Count * 100, 1) : 0);
                }).ToList());
        }).OrderBy(q => q.CorrectPercent).ToList();

        var students = await StudentResultsAsync(attempts, quiz.CourseId, total, ct);
        var buckets = new[] { ("0-49%", 0m, 50m), ("50-69%", 50m, 70m), ("70-89%", 70m, 90m), ("90-100%", 90m, 101m) }
            .Select(b => new ScoreBucketDto(b.Item1, percents.Count(p => p >= b.Item2 && p < b.Item3))).ToList();

        return new QuizAnalyticsDto(
            quizDto, enrolled, attempts.Count, submitted.Count,
            enrolled > 0 ? Math.Round((decimal)submitted.Count / enrolled * 100, 1) : 0,
            submitted.Count > 0 ? Math.Round(submitted.Average(a => a.Score!.Value), 2) : null,
            percents.Count > 0 ? Math.Round(percents.Average(), 1) : null,
            percents.Count > 0 ? Math.Round(Median(percents), 1) : null,
            percents.Count > 0 ? Math.Round(percents.Max(), 1) : null,
            percents.Count > 0 ? Math.Round(percents.Min(), 1) : null,
            buckets, questionAnalytics, students);
    }

    public async Task<List<TeacherAssignmentSummaryDto>> AssignmentsAsync(Guid teacherId, CancellationToken ct = default)
    {
        var courseIds = await TeacherCourseIdsAsync(teacherId, ct);
        var titles = await CourseTitlesAsync(courseIds, ct);
        var list = await db.Assignments.AsNoTracking().Where(a => courseIds.Contains(a.CourseId))
            .OrderByDescending(a => a.CreatedAt).ToListAsync(ct);
        var result = new List<TeacherAssignmentSummaryDto>();
        foreach (var assignment in list)
        {
            var submissions = await db.AssignmentSubmissions.AsNoTracking()
                .Where(s => s.AssignmentId == assignment.Id).ToListAsync(ct);
            var enrolled = await db.Enrollments.CountAsync(
                e => e.CourseId == assignment.CourseId && e.Status == EnrollmentStatus.Active, ct);
            result.Add(new TeacherAssignmentSummaryDto(
                assignment.Id, assignment.CourseId, titles.GetValueOrDefault(assignment.CourseId, ""),
                assignment.Title, assignment.Status, assignment.DueAt, assignment.MaxPoints,
                enrolled, submissions.Count, submissions.Count(s => s.Status == SubmissionStatus.Graded)));
        }
        return result;
    }

    public async Task<AssignmentDetailDto> AssignmentDetailAsync(
        Guid teacherId, Guid assignmentId, CancellationToken ct = default)
    {
        var assignment = await db.Assignments.AsNoTracking()
            .SingleOrDefaultAsync(a => a.Id == assignmentId, ct)
            ?? throw AppException.NotFound("Assignment not found.");
        await access.RequireOwnerAsync(teacherId, assignment.CourseId, ct);
        var dto = (await assignments.ListForCourseAsync(teacherId, assignment.CourseId, ct))
            .Single(a => a.Id == assignmentId);
        var submissions = await assignments.ListSubmissionsAsync(teacherId, assignmentId, ct);
        var enrolled = await db.Enrollments.CountAsync(
            e => e.CourseId == assignment.CourseId && e.Status == EnrollmentStatus.Active, ct);
        return new AssignmentDetailDto(
            dto, enrolled, submissions.Count,
            submissions.Count(s => s.Status == SubmissionStatus.Graded),
            submissions);
    }

    private async Task<List<QuizStudentResultDto>> StudentResultsAsync(
        List<QuizAttempt> attempts, Guid courseId, decimal total, CancellationToken ct)
    {
        var ids = attempts.Select(a => a.StudentUserId).Distinct().ToList();
        var users = await db.Users.AsNoTracking().Where(u => ids.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, ct);
        var groups = await GroupNamesByStudentAsync(courseId, ct);
        return attempts.Select(a => new QuizStudentResultDto(
            a.Id, a.StudentUserId,
            users.GetValueOrDefault(a.StudentUserId)?.DisplayName ?? "",
            users.GetValueOrDefault(a.StudentUserId)?.Email ?? "",
            groups.GetValueOrDefault(a.StudentUserId),
            a.Status, a.StartedAt, a.SubmittedAt, a.Score, total,
            a.Score.HasValue && total > 0 ? Math.Round(a.Score.Value / total * 100, 1) : null)).ToList();
    }

    private async Task<Dictionary<Guid, string>> GroupNamesByStudentAsync(Guid courseId, CancellationToken ct)
    {
        var enrollments = await db.Enrollments.AsNoTracking().Where(e => e.CourseId == courseId).ToListAsync(ct);
        var groupIds = enrollments.Select(e => e.GroupId).Distinct().ToList();
        var groups = await db.StudyGroups.AsNoTracking().Where(g => groupIds.Contains(g.Id))
            .ToDictionaryAsync(g => g.Id, g => g.Name, ct);
        return enrollments.ToDictionary(e => e.StudentUserId, e => groups.GetValueOrDefault(e.GroupId, ""));
    }

    private Task<List<Guid>> TeacherCourseIdsAsync(Guid teacherId, CancellationToken ct)
        => db.Courses.AsNoTracking().Where(c => c.TeacherId == teacherId).Select(c => c.Id).ToListAsync(ct);

    private Task<Dictionary<Guid, string>> CourseTitlesAsync(List<Guid> courseIds, CancellationToken ct)
        => db.Courses.AsNoTracking().Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.Title, ct);

    private static decimal Median(List<decimal> sorted)
        => sorted.Count % 2 == 1
            ? sorted[sorted.Count / 2]
            : (sorted[sorted.Count / 2 - 1] + sorted[sorted.Count / 2]) / 2;
}
