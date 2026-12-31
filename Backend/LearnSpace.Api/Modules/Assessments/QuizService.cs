using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Catalog;
using LearnSpace.Api.Modules.Enrollments;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Assessments;

public class QuizService(AppDbContext db, EnrollmentService access, InboxService inbox)
{
    public async Task<List<QuizDto>> ListForCourseAsync(Guid userId, Guid courseId, CancellationToken ct = default)
    {
        var course = await access.RequireCanViewAsync(userId, courseId, ct);
        var query = db.Quizzes.AsNoTracking().Where(q => q.CourseId == courseId);
        if (course.TeacherId != userId)
            query = query.Where(q => q.Status == AssessmentStatus.Published);
        var quizzes = await query.OrderBy(q => q.DueAt).ThenBy(q => q.CreatedAt).ToListAsync(ct);
        return await ToDtosAsync(quizzes, userId, includeQuestions: false, ct);
    }

    public async Task<QuizDto> GetAsync(Guid userId, Guid quizId, CancellationToken ct = default)
    {
        var quiz = await RequireQuizAsync(quizId, ct);
        var course = await access.RequireCanViewAsync(userId, quiz.CourseId, ct);
        var isOwner = course.TeacherId == userId;
        if (!isOwner && quiz.Status != AssessmentStatus.Published)
            throw AppException.NotFound("Quiz not found.");
        return (await ToDtosAsync([quiz], userId, includeQuestions: isOwner, ct))[0];
    }

    public async Task<QuizDto> CreateAsync(Guid teacherId, Guid courseId, QuizRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        await ValidateQuizRequestAsync(courseId, request, ct);
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var quiz = new Quiz { CourseId = courseId };
        ApplyQuizRequest(quiz, request);
        db.Quizzes.Add(quiz);
        await db.SaveChangesAsync(ct);
        await ReplaceQuestionsAsync(quiz.Id, request.Questions ?? [], ct);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return await GetAsync(teacherId, quiz.Id, ct);
    }

    public async Task<QuizDto> UpdateAsync(Guid teacherId, Guid quizId, QuizRequest request, CancellationToken ct = default)
    {
        var quiz = await db.Quizzes.SingleOrDefaultAsync(q => q.Id == quizId, ct)
            ?? throw AppException.NotFound("Quiz not found.");
        await access.RequireOwnerAsync(teacherId, quiz.CourseId, ct);
        if (quiz.Status == AssessmentStatus.Published)
            throw AppException.Conflict("A published quiz is frozen. Create a new quiz instead of editing it.");
        if (await db.QuizAttempts.AnyAsync(a => a.QuizId == quizId, ct))
            throw AppException.Conflict("A quiz cannot be edited after students have started it.");
        await ValidateQuizRequestAsync(quiz.CourseId, request, ct);
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        ApplyQuizRequest(quiz, request);
        var oldQuestions = await db.QuizQuestions.Where(q => q.QuizId == quizId).ToListAsync(ct);
        db.QuizQuestions.RemoveRange(oldQuestions);
        await db.SaveChangesAsync(ct);
        await ReplaceQuestionsAsync(quiz.Id, request.Questions ?? [], ct);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return await GetAsync(teacherId, quiz.Id, ct);
    }

    public async Task DeleteAsync(Guid teacherId, Guid quizId, CancellationToken ct = default)
    {
        var quiz = await db.Quizzes.SingleOrDefaultAsync(q => q.Id == quizId, ct)
            ?? throw AppException.NotFound("Quiz not found.");
        await access.RequireOwnerAsync(teacherId, quiz.CourseId, ct);
        if (await db.QuizAttempts.AnyAsync(a => a.QuizId == quizId, ct))
            throw AppException.Conflict("A quiz cannot be deleted after students have started it.");
        db.Quizzes.Remove(quiz);
        await db.SaveChangesAsync(ct);
    }

    public async Task<QuizAttemptDto> StartAttemptAsync(Guid studentUserId, Guid quizId, CancellationToken ct = default)
    {
        var quiz = await RequireQuizAsync(quizId, ct);
        var course = await access.RequireCanViewAsync(studentUserId, quiz.CourseId, ct);
        if (course.TeacherId == studentUserId)
            throw AppException.Forbidden("Teachers cannot take their own quiz as a student.");
        if (quiz.Status != AssessmentStatus.Published)
            throw AppException.NotFound("Quiz not found.");

        var existing = await db.QuizAttempts.SingleOrDefaultAsync(
            a => a.QuizId == quizId && a.StudentUserId == studentUserId, ct);
        if (existing is not null)
        {
            await FinalizeIfExpiredAsync(existing, ct);
            return await ToAttemptDtoAsync(existing, viewerIsOwner: false, ct);
        }

        var now = DateTime.UtcNow;
        var closesAt = quiz.ClosesAt ?? quiz.DueAt;
        if (quiz.OpensAt.HasValue && quiz.OpensAt.Value > now)
            throw AppException.Conflict("This quiz has not opened yet.");
        if (closesAt.HasValue && closesAt.Value <= now)
            throw AppException.Conflict("This quiz window has closed.");
        var deadline = now.AddMinutes(quiz.DurationMinutes);
        if (closesAt.HasValue && closesAt.Value < deadline) deadline = closesAt.Value;

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var attempt = new QuizAttempt
        {
            QuizId = quiz.Id,
            StudentUserId = studentUserId,
            StartedAt = now,
            DeadlineAt = deadline,
            Status = AttemptStatus.InProgress
        };
        db.QuizAttempts.Add(attempt);
        await db.SaveChangesAsync(ct);

        var questions = await db.QuizQuestions.AsNoTracking().Where(q => q.QuizId == quiz.Id)
            .OrderBy(q => q.SortOrder).ToListAsync(ct);
        var options = await db.QuizOptions.AsNoTracking()
            .Where(o => questions.Select(q => q.Id).Contains(o.QuestionId)).ToListAsync(ct);
        var rng = new Random(HashCode.Combine(attempt.Id, studentUserId));
        var shuffledQuestions = questions.OrderBy(_ => rng.Next()).ToList();
        db.QuizAnswers.AddRange(shuffledQuestions.Select((question, index) =>
        {
            var shuffledOptions = options.Where(o => o.QuestionId == question.Id)
                .OrderBy(_ => rng.Next()).ToList();
            return new QuizAnswer
            {
                AttemptId = attempt.Id,
                QuestionId = question.Id,
                TopicId = question.TopicId,
                SortOrder = index,
                QuestionPrompt = question.Prompt,
                QuestionType = question.Type,
                Points = question.Points,
                Explanation = question.Explanation,
                CorrectOptionId = shuffledOptions.SingleOrDefault(o => o.IsCorrect)?.Id,
                CorrectOptionText = shuffledOptions.SingleOrDefault(o => o.IsCorrect)?.Text,
                OptionsSnapshotJson = JsonSerializer.Serialize(shuffledOptions.Select((o, i) =>
                    new { id = o.Id, text = o.Text, sortOrder = i }))
            };
        }));
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return await ToAttemptDtoAsync(attempt, viewerIsOwner: false, ct);
    }

    public async Task<QuizAttemptDto> GetAttemptAsync(Guid userId, Guid attemptId, CancellationToken ct = default)
    {
        var attempt = await db.QuizAttempts.SingleOrDefaultAsync(a => a.Id == attemptId, ct)
            ?? throw AppException.NotFound("Quiz attempt not found.");
        var quiz = await RequireQuizAsync(attempt.QuizId, ct);
        var course = await access.RequireCourseAsync(quiz.CourseId, ct);
        var isOwner = course.TeacherId == userId;
        if (!isOwner && attempt.StudentUserId != userId)
            throw AppException.Forbidden("This attempt belongs to another student.");
        await FinalizeIfExpiredAsync(attempt, ct);
        return await ToAttemptDtoAsync(attempt, isOwner, ct);
    }

    public async Task<QuizAttemptDto> SubmitAttemptAsync(
        Guid studentUserId, Guid attemptId, SubmitAttemptRequest request, CancellationToken ct = default)
    {
        var attempt = await db.QuizAttempts.SingleOrDefaultAsync(a => a.Id == attemptId, ct)
            ?? throw AppException.NotFound("Quiz attempt not found.");
        if (attempt.StudentUserId != studentUserId)
            throw AppException.Forbidden("This attempt belongs to another student.");
        if (attempt.Status != AttemptStatus.InProgress)
            return await ToAttemptDtoAsync(attempt, viewerIsOwner: false, ct);
        if (DateTime.UtcNow > attempt.DeadlineAt)
        {
            await FinalizeAttemptAsync(attempt, attempt.DeadlineAt, ct);
            throw AppException.Conflict("Time is up. The attempt was submitted automatically.");
        }

        var answers = await db.QuizAnswers.Where(a => a.AttemptId == attempt.Id).ToListAsync(ct);
        var submitted = (request.Answers ?? []).GroupBy(a => a.QuestionId).ToDictionary(g => g.Key, g => g.Last());
        var questionIds = answers.Where(a => a.QuestionId.HasValue).Select(a => a.QuestionId!.Value).ToList();
        var options = await db.QuizOptions.AsNoTracking().Where(o => questionIds.Contains(o.QuestionId)).ToListAsync(ct);

        foreach (var answer in answers)
        {
            if (!answer.QuestionId.HasValue || !submitted.TryGetValue(answer.QuestionId.Value, out var input))
                continue;
            if (answer.QuestionType == QuestionType.MultipleChoice)
            {
                var option = input.SelectedOptionId.HasValue
                    ? options.SingleOrDefault(o => o.Id == input.SelectedOptionId.Value && o.QuestionId == answer.QuestionId.Value)
                    : null;
                if (input.SelectedOptionId.HasValue && option is null)
                    throw AppException.BadRequest("A selected option does not belong to its question.");
                answer.SelectedOptionId = option?.Id;
                answer.SelectedOptionText = option?.Text;
                answer.IsCorrect = option is not null &&
                    (answer.CorrectOptionId.HasValue
                        ? option.Id == answer.CorrectOptionId.Value
                        : option.IsCorrect);
                answer.AwardedPoints = answer.IsCorrect == true ? answer.Points : 0;
                answer.TextAnswer = null;
            }
            else
            {
                answer.TextAnswer = Input.OptionalNullable(input.TextAnswer, 10000);
                answer.SelectedOptionId = null;
                answer.SelectedOptionText = null;
                answer.IsCorrect = null;
                answer.AwardedPoints = null;
            }
        }
        await db.SaveChangesAsync(ct);
        await FinalizeAttemptAsync(attempt, DateTime.UtcNow, ct);
        return await ToAttemptDtoAsync(attempt, viewerIsOwner: false, ct);
    }

    public async Task<QuizAttemptDto> SaveAnswersAsync(
        Guid studentUserId, Guid attemptId, SaveAnswersRequest request, CancellationToken ct = default)
    {
        var attempt = await db.QuizAttempts.SingleOrDefaultAsync(a => a.Id == attemptId, ct)
            ?? throw AppException.NotFound("Quiz attempt not found.");
        if (attempt.StudentUserId != studentUserId)
            throw AppException.Forbidden("This attempt belongs to another student.");
        if (attempt.Status != AttemptStatus.InProgress)
            return await ToAttemptDtoAsync(attempt, viewerIsOwner: false, ct);
        if (DateTime.UtcNow > attempt.DeadlineAt)
        {
            await FinalizeAttemptAsync(attempt, attempt.DeadlineAt, ct);
            throw AppException.Conflict("Time is up. The attempt was submitted automatically.");
        }
        var answers = await db.QuizAnswers.Where(a => a.AttemptId == attempt.Id).ToListAsync(ct);
        foreach (var input in request.Answers ?? [])
        {
            var answer = answers.SingleOrDefault(a => a.QuestionId == input.QuestionId);
            if (answer is null) continue;
            var snapshot = ParseSnapshot(answer.OptionsSnapshotJson);
            var option = input.SelectedOptionId.HasValue
                ? snapshot.SingleOrDefault(o => o.Id == input.SelectedOptionId.Value) : null;
            if (input.SelectedOptionId.HasValue && option is null)
                throw AppException.BadRequest("A selected option does not belong to its question.");
            answer.SelectedOptionId = option?.Id;
            answer.SelectedOptionText = option?.Text;
        }
        await db.SaveChangesAsync(ct);
        return await ToAttemptDtoAsync(attempt, viewerIsOwner: false, ct);
    }

    public async Task<QuizDto> PublishAsync(Guid teacherId, Guid quizId, CancellationToken ct = default)
    {
        var quiz = await db.Quizzes.SingleOrDefaultAsync(q => q.Id == quizId, ct)
            ?? throw AppException.NotFound("Quiz not found.");
        await access.RequireOwnerAsync(teacherId, quiz.CourseId, ct);
        if (!await db.QuizQuestions.AnyAsync(q => q.QuizId == quizId, ct))
            throw AppException.BadRequest("A published quiz needs at least one question.");
        quiz.Status = AssessmentStatus.Published;
        quiz.PublishedAt ??= DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return await GetAsync(teacherId, quizId, ct);
    }

    public async Task<List<QuizAttemptDto>> ListAttemptsAsync(Guid teacherId, Guid quizId, CancellationToken ct = default)
    {
        var quiz = await RequireQuizAsync(quizId, ct);
        await access.RequireOwnerAsync(teacherId, quiz.CourseId, ct);
        var attempts = await db.QuizAttempts.Where(a => a.QuizId == quizId)
            .OrderByDescending(a => a.StartedAt).ToListAsync(ct);
        foreach (var attempt in attempts) await FinalizeIfExpiredAsync(attempt, ct);
        var result = new List<QuizAttemptDto>();
        foreach (var attempt in attempts)
            result.Add(await ToAttemptDtoAsync(attempt, viewerIsOwner: true, ct));
        return result;
    }

    public async Task<QuizAttemptDto> GradeAttemptAsync(
        Guid teacherId, Guid attemptId, GradeAttemptRequest request, CancellationToken ct = default)
    {
        var attempt = await db.QuizAttempts.SingleOrDefaultAsync(a => a.Id == attemptId, ct)
            ?? throw AppException.NotFound("Quiz attempt not found.");
        var quiz = await RequireQuizAsync(attempt.QuizId, ct);
        await access.RequireOwnerAsync(teacherId, quiz.CourseId, ct);
        await FinalizeIfExpiredAsync(attempt, ct);
        if (attempt.Status is AttemptStatus.InProgress)
            throw AppException.Conflict("The student has not submitted this attempt yet.");

        var answers = await db.QuizAnswers.Where(a => a.AttemptId == attempt.Id).ToListAsync(ct);
        var grades = (request.Answers ?? []).GroupBy(a => a.AnswerId).ToDictionary(g => g.Key, g => g.Last());
        foreach (var answer in answers.Where(a => a.QuestionType == QuestionType.Written))
        {
            if (!grades.TryGetValue(answer.Id, out var grade))
                throw AppException.BadRequest("Grade every written answer before saving.");
            if (grade.AwardedPoints < 0 || grade.AwardedPoints > answer.Points)
                throw AppException.BadRequest("Awarded points must be between zero and the question points.");
            answer.AwardedPoints = grade.AwardedPoints;
            answer.TeacherNote = Input.Optional(grade.TeacherNote, 5000);
        }
        attempt.Feedback = Input.Optional(request.Feedback, 5000);
        attempt.Score = answers.Sum(a => a.AwardedPoints ?? 0);
        attempt.Status = AttemptStatus.Graded;
        await db.SaveChangesAsync(ct);
        return await ToAttemptDtoAsync(attempt, viewerIsOwner: true, ct);
    }

    private async Task FinalizeIfExpiredAsync(QuizAttempt attempt, CancellationToken ct)
    {
        if (attempt.Status == AttemptStatus.InProgress && DateTime.UtcNow > attempt.DeadlineAt)
            await FinalizeAttemptAsync(attempt, attempt.DeadlineAt, ct);
    }

    private async Task FinalizeAttemptAsync(QuizAttempt attempt, DateTime submittedAt, CancellationToken ct)
    {
        if (attempt.Status != AttemptStatus.InProgress) return;
        var answers = await db.QuizAnswers.Where(a => a.AttemptId == attempt.Id).ToListAsync(ct);
        foreach (var answer in answers.Where(a => a.QuestionType == QuestionType.MultipleChoice))
        {
            answer.IsCorrect ??= false;
            answer.AwardedPoints ??= 0;
        }
        attempt.SubmittedAt = submittedAt;
        var hasWritten = answers.Any(a => a.QuestionType == QuestionType.Written);
        attempt.Status = hasWritten ? AttemptStatus.PendingGrading : AttemptStatus.Graded;
        attempt.Score = hasWritten ? null : answers.Sum(a => a.AwardedPoints ?? 0);
        await db.SaveChangesAsync(ct);
        await inbox.NotifyQuizSubmittedAsync(attempt, ct);
    }

    private async Task<Quiz> RequireQuizAsync(Guid quizId, CancellationToken ct)
        => await db.Quizzes.AsNoTracking().SingleOrDefaultAsync(q => q.Id == quizId, ct)
            ?? throw AppException.NotFound("Quiz not found.");

    private async Task ValidateQuizRequestAsync(Guid courseId, QuizRequest request, CancellationToken ct)
    {
        if (request.DurationMinutes < 1) throw AppException.BadRequest("Quiz duration must be positive.");
        var opens = Input.Utc(request.OpensAt);
        var closes = Input.Utc(request.ClosesAt) ?? Input.Utc(request.DueAt);
        if (opens.HasValue && closes.HasValue && closes.Value <= opens.Value)
            throw AppException.BadRequest("Quiz close time must be after its open time.");
        if (request.LectureId.HasValue && !await db.Lectures.AnyAsync(l => l.Id == request.LectureId.Value && l.CourseId == courseId, ct))
            throw AppException.NotFound("Lecture not found in this course.");
        var topicIds = new List<Guid>();
        if (request.TopicId.HasValue) topicIds.Add(request.TopicId.Value);
        topicIds.AddRange((request.Questions ?? []).Where(q => q.TopicId.HasValue).Select(q => q.TopicId!.Value));
        topicIds = topicIds.Distinct().ToList();
        if (await db.CourseTopics.CountAsync(t => t.CourseId == courseId && topicIds.Contains(t.Id), ct) != topicIds.Count)
            throw AppException.NotFound("One or more topics were not found in this course.");

        var questions = request.Questions ?? [];
        if (request.Status == AssessmentStatus.Published && questions.Count == 0)
            throw AppException.BadRequest("A published quiz needs at least one question.");
        foreach (var question in questions)
        {
            Input.Required(question.Prompt, "Question prompt", 5000);
            if (question.Points <= 0) throw AppException.BadRequest("Question points must be positive.");
            var options = question.Options ?? [];
            if (question.Type == QuestionType.MultipleChoice)
            {
                if (options.Count < 2) throw AppException.BadRequest("A multiple-choice question needs at least two options.");
                if (options.Count(o => o.IsCorrect) != 1)
                    throw AppException.BadRequest("A multiple-choice question needs exactly one correct option.");
                QuizPoolService.ValidateOptions(options);
            }
            else
                throw AppException.BadRequest("Quizzes are multiple-choice only for now. Written questions will return with the AI features.");
        }
    }

    private static void ApplyQuizRequest(Quiz quiz, QuizRequest request)
    {
        quiz.LectureId = request.LectureId;
        quiz.TopicId = request.TopicId;
        quiz.Title = Input.Required(request.Title, "Quiz title", 200);
        quiz.Instructions = Input.Optional(request.Instructions, 5000);
        quiz.OpensAt = Input.Utc(request.OpensAt);
        quiz.ClosesAt = Input.Utc(request.ClosesAt) ?? Input.Utc(request.DueAt);
        quiz.DueAt = quiz.ClosesAt;
        if (request.Status == AssessmentStatus.Published) quiz.PublishedAt ??= DateTime.UtcNow;
        quiz.DurationMinutes = request.DurationMinutes;
        quiz.Status = request.Status;
    }

    private async Task ReplaceQuestionsAsync(Guid quizId, List<QuizQuestionRequest> requests, CancellationToken ct)
    {
        for (var i = 0; i < requests.Count; i++)
        {
            var request = requests[i];
            var question = new QuizQuestion
            {
                QuizId = quizId,
                TopicId = request.TopicId,
                Type = request.Type,
                Prompt = Input.Required(request.Prompt, "Question prompt", 5000),
                Points = request.Points,
                Explanation = Input.Optional(request.Explanation, 5000),
                SortOrder = i,
                Source = QuestionSource.Manual,
                Status = QuestionStatus.Approved
            };
            db.QuizQuestions.Add(question);
            await db.SaveChangesAsync(ct);
            var options = request.Options ?? [];
            db.QuizOptions.AddRange(options.Select((option, index) => new QuizOption
            {
                QuestionId = question.Id,
                Text = Input.Required(option.Text, "Option text", 2000),
                IsCorrect = option.IsCorrect,
                SortOrder = index
            }));
            await db.SaveChangesAsync(ct);
        }
    }

    private async Task<List<QuizDto>> ToDtosAsync(
        List<Quiz> quizzes, Guid userId, bool includeQuestions, CancellationToken ct)
    {
        if (quizzes.Count == 0) return [];
        var quizIds = quizzes.Select(q => q.Id).ToList();
        var courseIds = quizzes.Select(q => q.CourseId).Distinct().ToList();
        var courses = await db.Courses.AsNoTracking().Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.Title, ct);
        var lectureIds = quizzes.Where(q => q.LectureId.HasValue).Select(q => q.LectureId!.Value).Distinct().ToList();
        var lectures = await db.Lectures.AsNoTracking().Where(l => lectureIds.Contains(l.Id))
            .ToDictionaryAsync(l => l.Id, l => l.Title, ct);
        var questions = await db.QuizQuestions.AsNoTracking().Where(q => quizIds.Contains(q.QuizId))
            .OrderBy(q => q.SortOrder).ToListAsync(ct);
        var topicIds = quizzes.Where(q => q.TopicId.HasValue).Select(q => q.TopicId!.Value)
            .Concat(questions.Where(q => q.TopicId.HasValue).Select(q => q.TopicId!.Value)).Distinct().ToList();
        var topics = await db.CourseTopics.AsNoTracking().Where(t => topicIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, t => t.Name, ct);
        var options = includeQuestions
            ? await db.QuizOptions.AsNoTracking().Where(o => questions.Select(q => q.Id).Contains(o.QuestionId))
                .OrderBy(o => o.SortOrder).ToListAsync(ct)
            : [];
        var attempts = await db.QuizAttempts.AsNoTracking().Where(a => quizIds.Contains(a.QuizId)).ToListAsync(ct);

        return quizzes.Select(quiz =>
        {
            var quizQuestions = questions.Where(q => q.QuizId == quiz.Id).ToList();
            var myAttempt = attempts.SingleOrDefault(a => a.QuizId == quiz.Id && a.StudentUserId == userId);
            return new QuizDto(
                quiz.Id, quiz.CourseId, courses.GetValueOrDefault(quiz.CourseId, ""),
                quiz.LectureId, quiz.LectureId.HasValue ? lectures.GetValueOrDefault(quiz.LectureId.Value) : null,
                quiz.TopicId, quiz.TopicId.HasValue ? topics.GetValueOrDefault(quiz.TopicId.Value) : null,
                quiz.Title, quiz.Instructions, quiz.Status, quiz.DueAt, quiz.DurationMinutes,
                quizQuestions.Sum(q => q.Points), quizQuestions.Count,
                attempts.Count(a => a.QuizId == quiz.Id),
                myAttempt is null ? null : new AttemptSummaryDto(
                    myAttempt.Id, myAttempt.Status, myAttempt.StartedAt, myAttempt.DeadlineAt, myAttempt.SubmittedAt, myAttempt.Score),
                includeQuestions
                    ? quizQuestions.Select(question => new QuizQuestionDto(
                        question.Id, question.TopicId,
                        question.TopicId.HasValue ? topics.GetValueOrDefault(question.TopicId.Value) : null,
                        question.Type, question.Prompt, question.Points, question.Explanation, question.SortOrder,
                        question.Source, question.Status,
                        options.Where(o => o.QuestionId == question.Id)
                            .Select(o => new QuizOptionDto(o.Id, o.Text, o.IsCorrect, o.SortOrder)).ToList())).ToList()
                    : [],
                quiz.CreatedAt, quiz.UpdatedAt, quiz.OpensAt, quiz.ClosesAt, quiz.PublishedAt);
        }).ToList();
    }

    private async Task<QuizAttemptDto> ToAttemptDtoAsync(QuizAttempt attempt, bool viewerIsOwner, CancellationToken ct)
    {
        var quiz = await RequireQuizAsync(attempt.QuizId, ct);
        var course = await access.RequireCourseAsync(quiz.CourseId, ct);
        var student = await db.Users.AsNoTracking().SingleOrDefaultAsync(u => u.Id == attempt.StudentUserId, ct);
        var answers = await db.QuizAnswers.AsNoTracking().Where(a => a.AttemptId == attempt.Id)
            .OrderBy(a => a.SortOrder).ThenBy(a => a.CreatedAt).ToListAsync(ct);
        var questionIds = answers.Where(a => a.QuestionId.HasValue).Select(a => a.QuestionId!.Value).ToList();
        var options = await db.QuizOptions.AsNoTracking().Where(o => questionIds.Contains(o.QuestionId))
            .OrderBy(o => o.SortOrder).ToListAsync(ct);
        var topicIds = answers.Where(a => a.TopicId.HasValue).Select(a => a.TopicId!.Value).Distinct().ToList();
        var topics = await db.CourseTopics.AsNoTracking().Where(t => topicIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, t => t.Name, ct);
        var windowClosed = !(quiz.ClosesAt ?? quiz.DueAt).HasValue ||
            (quiz.ClosesAt ?? quiz.DueAt)!.Value <= DateTime.UtcNow;
        var reveal = viewerIsOwner ||
            (attempt.Status != AttemptStatus.InProgress && windowClosed);

        return new QuizAttemptDto(
            attempt.Id, quiz.Id, course.Id, course.Title, quiz.Title,
            attempt.StudentUserId, student?.DisplayName ?? "", student?.Email ?? "",
            attempt.Status, attempt.StartedAt, attempt.DeadlineAt, attempt.SubmittedAt,
            attempt.Score, answers.Sum(a => a.Points), attempt.Feedback,
            answers.Select(answer => new AttemptAnswerDto(
                answer.Id, answer.QuestionId, answer.TopicId,
                answer.TopicId.HasValue ? topics.GetValueOrDefault(answer.TopicId.Value) : null,
                answer.QuestionPrompt, answer.QuestionType, answer.Points,
                reveal ? answer.Explanation : "",
                SnapshotOptions(answer, options, reveal),
                answer.SelectedOptionId, answer.SelectedOptionText,
                reveal ? answer.CorrectOptionText : null,
                reveal ? answer.IsCorrect : null,
                answer.TextAnswer, reveal ? answer.AwardedPoints : null,
                reveal ? answer.TeacherNote : "")).ToList());
    }

    private record SnapshotOption(Guid Id, string Text, int SortOrder);

    private static List<SnapshotOption> ParseSnapshot(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<List<SnapshotOption>>(json,
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? [];
        }
        catch { return []; }
    }

    private static List<QuizOptionDto> SnapshotOptions(
        QuizAnswer answer, List<QuizOption> liveOptions, bool reveal)
    {
        var snapshot = ParseSnapshot(answer.OptionsSnapshotJson);
        if (snapshot.Count == 0)
            return liveOptions.Where(o => o.QuestionId == answer.QuestionId)
                .Select(o => new QuizOptionDto(o.Id, o.Text, reveal ? o.IsCorrect : null, o.SortOrder)).ToList();
        return snapshot.OrderBy(o => o.SortOrder).Select(o => new QuizOptionDto(
            o.Id, o.Text, reveal ? o.Id == answer.CorrectOptionId : null, o.SortOrder)).ToList();
    }
}
