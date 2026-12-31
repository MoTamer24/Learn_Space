using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Catalog;
using LearnSpace.Api.Modules.Content;
using LearnSpace.Api.Modules.Enrollments;
using LearnSpace.Api.Modules.Groups;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Assessments;

public class LearningService(
    AppDbContext db,
    CourseService courses,
    EnrollmentService enrollments,
    GroupService groups)
{
    public async Task<List<TodoItemDto>> TodoAsync(Guid studentUserId, CancellationToken ct = default)
    {
        var courseIds = await EnrolledCourseIdsAsync(studentUserId, ct);
        if (courseIds.Count == 0) return [];
        var courseTitles = await CourseTitlesAsync(courseIds, ct);

        var quizzes = await db.Quizzes.AsNoTracking()
            .Where(q => courseIds.Contains(q.CourseId) && q.Status == AssessmentStatus.Published).ToListAsync(ct);
        var quizIds = quizzes.Select(q => q.Id).ToList();
        var attempts = await db.QuizAttempts.AsNoTracking()
            .Where(a => a.StudentUserId == studentUserId && quizIds.Contains(a.QuizId))
            .ToDictionaryAsync(a => a.QuizId, ct);
        var quizPoints = await db.QuizQuestions.AsNoTracking().Where(q => q.QuizId != null && quizIds.Contains(q.QuizId.Value))
            .GroupBy(q => q.QuizId!.Value).Select(g => new { QuizId = g.Key, Points = g.Sum(q => q.Points) })
            .ToDictionaryAsync(x => x.QuizId, x => x.Points, ct);

        var assignments = await db.Assignments.AsNoTracking()
            .Where(a => courseIds.Contains(a.CourseId) && a.Status == AssessmentStatus.Published).ToListAsync(ct);
        var assignmentIds = assignments.Select(a => a.Id).ToList();
        var submissions = await db.AssignmentSubmissions.AsNoTracking()
            .Where(s => s.StudentUserId == studentUserId && assignmentIds.Contains(s.AssignmentId))
            .ToDictionaryAsync(s => s.AssignmentId, ct);

        // To do is an action list, not a history: submitted, pending-grading,
        // and graded work belongs in Grades/course pages, not here.
        var items = new List<TodoItemDto>();
        items.AddRange(quizzes
            .Where(quiz => !attempts.TryGetValue(quiz.Id, out var attempt)
                           || attempt.Status == AttemptStatus.InProgress)
            .Select(quiz =>
            {
                attempts.TryGetValue(quiz.Id, out var attempt);
                var status = attempt?.Status.ToString() ?? "NotStarted";
                return new TodoItemDto(quiz.Id, "Quiz", quiz.CourseId, courseTitles.GetValueOrDefault(quiz.CourseId, ""),
                    quiz.Title, quiz.DueAt, status, attempt?.Score, quizPoints.GetValueOrDefault(quiz.Id));
            }));
        items.AddRange(assignments
            .Where(assignment => !submissions.ContainsKey(assignment.Id))
            .Select(assignment => new TodoItemDto(assignment.Id, "Assignment", assignment.CourseId,
                courseTitles.GetValueOrDefault(assignment.CourseId, ""), assignment.Title, assignment.DueAt,
                "NotSubmitted", null, assignment.MaxPoints)));
        return items.OrderBy(i => i.DueAt ?? DateTime.MaxValue).ThenBy(i => i.Title).ToList();
    }

    public async Task<GradesDto> GradesAsync(Guid studentUserId, CancellationToken ct = default)
    {
        var courseIds = await EnrolledCourseIdsAsync(studentUserId, ct);
        if (courseIds.Count == 0) return new GradesDto(null, []);
        var courseTitles = await CourseTitlesAsync(courseIds, ct);

        var quizzes = await db.Quizzes.AsNoTracking()
            .Where(q => courseIds.Contains(q.CourseId) && q.Status == AssessmentStatus.Published).ToListAsync(ct);
        var quizIds = quizzes.Select(q => q.Id).ToList();
        var attempts = await db.QuizAttempts.AsNoTracking()
            .Where(a => a.StudentUserId == studentUserId && quizIds.Contains(a.QuizId))
            .ToDictionaryAsync(a => a.QuizId, ct);
        var quizPoints = await db.QuizQuestions.AsNoTracking().Where(q => q.QuizId != null && quizIds.Contains(q.QuizId.Value))
            .GroupBy(q => q.QuizId!.Value).Select(g => new { QuizId = g.Key, Points = g.Sum(q => q.Points) })
            .ToDictionaryAsync(x => x.QuizId, x => x.Points, ct);

        var assignments = await db.Assignments.AsNoTracking()
            .Where(a => courseIds.Contains(a.CourseId) && a.Status == AssessmentStatus.Published).ToListAsync(ct);
        var assignmentIds = assignments.Select(a => a.Id).ToList();
        var submissions = await db.AssignmentSubmissions.AsNoTracking()
            .Where(s => s.StudentUserId == studentUserId && assignmentIds.Contains(s.AssignmentId))
            .ToDictionaryAsync(s => s.AssignmentId, ct);

        var courseGrades = new List<CourseGradesDto>();
        foreach (var courseId in courseIds)
        {
            var items = new List<GradeItemDto>();
            foreach (var quiz in quizzes.Where(q => q.CourseId == courseId))
            {
                attempts.TryGetValue(quiz.Id, out var attempt);
                items.Add(new GradeItemDto(quiz.Id, "Quiz", quiz.Title,
                    attempt?.Status.ToString() ?? "NotStarted", attempt?.Score,
                    quizPoints.GetValueOrDefault(quiz.Id), attempt?.Feedback ?? "", attempt?.SubmittedAt));
            }
            foreach (var assignment in assignments.Where(a => a.CourseId == courseId))
            {
                submissions.TryGetValue(assignment.Id, out var submission);
                items.Add(new GradeItemDto(assignment.Id, "Assignment", assignment.Title,
                    submission?.Status.ToString() ?? "NotSubmitted", submission?.Score,
                    assignment.MaxPoints, submission?.Feedback ?? "", submission?.GradedAt ?? submission?.SubmittedAt));
            }
            courseGrades.Add(new CourseGradesDto(courseId, courseTitles.GetValueOrDefault(courseId, ""),
                Percent(items), items));
        }
        var allItems = courseGrades.SelectMany(c => c.Items).ToList();
        return new GradesDto(Percent(allItems), courseGrades.OrderBy(c => c.CourseTitle).ToList());
    }

    public async Task<StudentDashboardDto> StudentDashboardAsync(Guid studentUserId, CancellationToken ct = default)
    {
        var myEnrollments = await enrollments.GetMineAsync(studentUserId, ct);
        var todo = await TodoAsync(studentUserId, ct);
        var upcoming = todo.Where(i => i.Status is "NotStarted" or "NotSubmitted" or "InProgress").ToList();
        var completedLectures = await db.LectureProgress.CountAsync(
            p => p.StudentUserId == studentUserId && p.IsCompleted, ct);
        var groupIds = myEnrollments.Select(e => e.Group.Id).ToList();
        var weeklySchedule = await (from schedule in db.GroupSchedules.AsNoTracking()
                                    join cohort in db.StudyGroups.AsNoTracking() on schedule.GroupId equals cohort.Id
                                    join course in db.Courses.AsNoTracking() on cohort.CourseId equals course.Id
                                    where groupIds.Contains(cohort.Id)
                                    orderby schedule.DayOfWeek, schedule.StartTime
                                    select new WeeklyScheduleDto(course.Id, course.Title, cohort.Id, cohort.Name,
                                        schedule.DayOfWeek, schedule.StartTime, schedule.EndTime)).ToListAsync(ct);
        return new StudentDashboardDto(
            myEnrollments.Count, completedLectures, upcoming.Count,
            myEnrollments.Select(e => e.Course).ToList(), upcoming.Take(10).ToList(), weeklySchedule);
    }

    public async Task<TeacherDashboardDto> TeacherDashboardAsync(Guid teacherId, CancellationToken ct = default)
    {
        var myCourses = await courses.ListMineAsync(teacherId, ct);
        var courseIds = myCourses.Select(c => c.Id).ToList();
        var enrolledStudentCount = courseIds.Count == 0 ? 0 : await db.Enrollments.AsNoTracking()
            .Where(e => courseIds.Contains(e.CourseId) && e.Status == EnrollmentStatus.Active)
            .Select(e => e.StudentUserId).Distinct().CountAsync(ct);

        var pendingAttempts = await (from attempt in db.QuizAttempts.AsNoTracking()
                                     join quiz in db.Quizzes.AsNoTracking() on attempt.QuizId equals quiz.Id
                                     join course in db.Courses.AsNoTracking() on quiz.CourseId equals course.Id
                                     where course.TeacherId == teacherId && attempt.Status == AttemptStatus.PendingGrading
                                     orderby attempt.SubmittedAt
                                     select new { attempt, quiz, course }).ToListAsync(ct);
        var pendingSubmissions = await (from submission in db.AssignmentSubmissions.AsNoTracking()
                                        join assignment in db.Assignments.AsNoTracking() on submission.AssignmentId equals assignment.Id
                                        join course in db.Courses.AsNoTracking() on assignment.CourseId equals course.Id
                                        where course.TeacherId == teacherId && submission.Status == SubmissionStatus.Submitted
                                        orderby submission.SubmittedAt
                                        select new { submission, assignment, course }).ToListAsync(ct);

        var grading = new List<TodoItemDto>();
        foreach (var row in pendingAttempts)
        {
            var points = await db.QuizAnswers.AsNoTracking().Where(a => a.AttemptId == row.attempt.Id)
                .SumAsync(a => a.Points, ct);
            grading.Add(new TodoItemDto(row.attempt.Id, "QuizAttempt", row.course.Id, row.course.Title,
                row.quiz.Title, row.attempt.SubmittedAt, row.attempt.Status.ToString(), null, points));
        }
        grading.AddRange(pendingSubmissions.Select(row => new TodoItemDto(
            row.submission.Id, "AssignmentSubmission", row.course.Id, row.course.Title,
            row.assignment.Title, row.submission.SubmittedAt, row.submission.Status.ToString(),
            null, row.assignment.MaxPoints)));

        var weeklySchedule = await (from schedule in db.GroupSchedules.AsNoTracking()
                                    join cohort in db.StudyGroups.AsNoTracking() on schedule.GroupId equals cohort.Id
                                    join course in db.Courses.AsNoTracking() on cohort.CourseId equals course.Id
                                    where cohort.TeacherId == teacherId
                                    orderby schedule.DayOfWeek, schedule.StartTime
                                    select new WeeklyScheduleDto(course.Id, course.Title, cohort.Id, cohort.Name,
                                        schedule.DayOfWeek, schedule.StartTime, schedule.EndTime)).ToListAsync(ct);
        var sessions = await groups.TeacherScheduleAsync(teacherId, ct);
        return new TeacherDashboardDto(
            myCourses.Count, enrolledStudentCount, grading.Count, myCourses,
            grading.OrderBy(g => g.DueAt ?? DateTime.MaxValue).Take(10).ToList(),
            weeklySchedule, sessions);
    }

    private async Task<List<Guid>> EnrolledCourseIdsAsync(Guid studentUserId, CancellationToken ct)
        => await db.Enrollments.AsNoTracking()
            .Where(e => e.StudentUserId == studentUserId && e.Status == EnrollmentStatus.Active)
            .Select(e => e.CourseId).Distinct().ToListAsync(ct);

    private async Task<Dictionary<Guid, string>> CourseTitlesAsync(List<Guid> courseIds, CancellationToken ct)
        => await db.Courses.AsNoTracking().Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.Title, ct);

    private static decimal? Percent(List<GradeItemDto> items)
    {
        var graded = items.Where(i => i.Score.HasValue && i.MaxPoints > 0).ToList();
        if (graded.Count == 0) return null;
        return Math.Round(graded.Sum(i => i.Score!.Value) * 100m / graded.Sum(i => i.MaxPoints), 1);
    }
}
