using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Common.Storage;
using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Enrollments;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Assessments;

public class AssignmentService(
    AppDbContext db,
    EnrollmentService access,
    IStorageService storage,
    UploadValidator uploads,
    InboxService inbox)
{
    public async Task<List<AssignmentDto>> ListForCourseAsync(Guid userId, Guid courseId, CancellationToken ct = default)
    {
        var course = await access.RequireCanViewAsync(userId, courseId, ct);
        var query = db.Assignments.AsNoTracking().Where(a => a.CourseId == courseId);
        if (course.TeacherId != userId)
            query = query.Where(a => a.Status == AssessmentStatus.Published);
        var assignments = await query.OrderBy(a => a.DueAt).ThenBy(a => a.CreatedAt).ToListAsync(ct);
        return await ToDtosAsync(assignments, userId, ct);
    }

    public async Task<AssignmentDto> CreateAsync(
        Guid teacherId, Guid courseId, AssignmentRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var assignment = new Assignment { CourseId = courseId };
        ApplyRequest(assignment, request);
        db.Assignments.Add(assignment);
        await db.SaveChangesAsync(ct);
        return (await ToDtosAsync([assignment], teacherId, ct))[0];
    }

    public async Task<AssignmentDto> UpdateAsync(
        Guid teacherId, Guid assignmentId, AssignmentRequest request, CancellationToken ct = default)
    {
        var assignment = await db.Assignments.SingleOrDefaultAsync(a => a.Id == assignmentId, ct)
            ?? throw AppException.NotFound("Assignment not found.");
        await access.RequireOwnerAsync(teacherId, assignment.CourseId, ct);
        ApplyRequest(assignment, request);
        await db.SaveChangesAsync(ct);
        return (await ToDtosAsync([assignment], teacherId, ct))[0];
    }

    public async Task DeleteAsync(Guid teacherId, Guid assignmentId, CancellationToken ct = default)
    {
        var assignment = await db.Assignments.SingleOrDefaultAsync(a => a.Id == assignmentId, ct)
            ?? throw AppException.NotFound("Assignment not found.");
        await access.RequireOwnerAsync(teacherId, assignment.CourseId, ct);
        if (await db.AssignmentSubmissions.AnyAsync(s => s.AssignmentId == assignmentId, ct))
            throw AppException.Conflict("An assignment cannot be deleted after students have submitted it.");
        db.Assignments.Remove(assignment);
        await db.SaveChangesAsync(ct);
    }

    public async Task<SubmissionDto> SubmitAsync(
        Guid studentUserId, Guid assignmentId, string? note, IFormFile file, CancellationToken ct = default)
    {
        uploads.Validate(file, UploadKinds.Submission);
        var assignment = await db.Assignments.AsNoTracking().SingleOrDefaultAsync(a => a.Id == assignmentId, ct)
            ?? throw AppException.NotFound("Assignment not found.");
        var course = await access.RequireCanViewAsync(studentUserId, assignment.CourseId, ct);
        if (course.TeacherId == studentUserId)
            throw AppException.Forbidden("Teachers cannot submit assignments as students.");
        if (assignment.Status != AssessmentStatus.Published)
            throw AppException.NotFound("Assignment not found.");

        var existing = await db.AssignmentSubmissions
            .SingleOrDefaultAsync(s => s.AssignmentId == assignmentId && s.StudentUserId == studentUserId, ct);
        var now = DateTime.UtcNow;
        var isLate = assignment.DueAt.HasValue && now > assignment.DueAt.Value;
        if (existing is not null && existing.Status == SubmissionStatus.Graded)
            throw AppException.Conflict("A graded submission cannot be replaced.");
        if (existing is not null && isLate)
            throw AppException.Conflict("The deadline has passed, so the existing submission cannot be replaced.");

        await using var stream = file.OpenReadStream();
        var newKey = await storage.SaveAsync(stream, file.FileName, ct);
        var oldKey = existing?.StorageKey;
        try
        {
            if (existing is null)
            {
                existing = new AssignmentSubmission
                {
                    AssignmentId = assignmentId,
                    StudentUserId = studentUserId
                };
                db.AssignmentSubmissions.Add(existing);
            }
            existing.StorageKey = newKey;
            existing.FileName = UploadValidator.CleanFileName(file.FileName);
            existing.ContentType = UploadValidator.ContentTypeFor(file.FileName);
            existing.SizeBytes = file.Length;
            existing.Note = Input.Optional(note, 5000);
            existing.SubmittedAt = now;
            existing.IsLate = isLate;
            existing.Status = SubmissionStatus.Submitted;
            existing.Score = null;
            existing.Feedback = "";
            existing.GradedAt = null;
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            await storage.TryDeleteAsync(newKey);
            throw;
        }
        if (oldKey is not null && oldKey != newKey) await storage.TryDeleteAsync(oldKey);
        await inbox.NotifyAssignmentSubmittedAsync(existing, ct);
        return await ToSubmissionDtoAsync(existing, ct);
    }

    public async Task<List<SubmissionDto>> ListSubmissionsAsync(Guid teacherId, Guid assignmentId, CancellationToken ct = default)
    {
        var assignment = await db.Assignments.AsNoTracking().SingleOrDefaultAsync(a => a.Id == assignmentId, ct)
            ?? throw AppException.NotFound("Assignment not found.");
        await access.RequireOwnerAsync(teacherId, assignment.CourseId, ct);
        var submissions = await db.AssignmentSubmissions.AsNoTracking()
            .Where(s => s.AssignmentId == assignmentId).OrderByDescending(s => s.SubmittedAt).ToListAsync(ct);
        var result = new List<SubmissionDto>();
        foreach (var submission in submissions) result.Add(await ToSubmissionDtoAsync(submission, ct));
        return result;
    }

    public async Task<SubmissionDto> GetSubmissionAsync(Guid userId, Guid submissionId, CancellationToken ct = default)
    {
        var submission = await RequireSubmissionAsync(submissionId, ct);
        await RequireSubmissionAccessAsync(userId, submission, ct);
        return await ToSubmissionDtoAsync(submission, ct);
    }

    public async Task<(Stream Content, string ContentType, string FileName)> OpenSubmissionAsync(
        Guid userId, Guid submissionId, CancellationToken ct = default)
    {
        var submission = await RequireSubmissionAsync(submissionId, ct);
        await RequireSubmissionAccessAsync(userId, submission, ct);
        return (await storage.OpenReadAsync(submission.StorageKey, ct), submission.ContentType, submission.FileName);
    }

    public async Task<SubmissionDto> GradeAsync(
        Guid teacherId, Guid submissionId, GradeSubmissionRequest request, CancellationToken ct = default)
    {
        var submission = await db.AssignmentSubmissions.SingleOrDefaultAsync(s => s.Id == submissionId, ct)
            ?? throw AppException.NotFound("Submission not found.");
        var assignment = await db.Assignments.AsNoTracking().SingleAsync(a => a.Id == submission.AssignmentId, ct);
        await access.RequireOwnerAsync(teacherId, assignment.CourseId, ct);
        if (request.Score < 0 || request.Score > assignment.MaxPoints)
            throw AppException.BadRequest("Score must be between zero and the assignment max points.");
        submission.Score = request.Score;
        submission.Feedback = Input.Optional(request.Feedback, 5000);
        submission.Status = SubmissionStatus.Graded;
        submission.GradedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return await ToSubmissionDtoAsync(submission, ct);
    }

    public async Task<AssignmentAttachmentDto> AddAttachmentAsync(
        Guid teacherId, Guid assignmentId, string? title, IFormFile file, CancellationToken ct = default)
    {
        uploads.Validate(file, UploadKinds.Submission);
        var assignment = await db.Assignments.AsNoTracking()
            .SingleOrDefaultAsync(a => a.Id == assignmentId, ct)
            ?? throw AppException.NotFound("Assignment not found.");
        await access.RequireOwnerAsync(teacherId, assignment.CourseId, ct);
        await using var stream = file.OpenReadStream();
        var key = await storage.SaveAsync(stream, file.FileName, ct);
        var attachment = new AssignmentAttachment
        {
            AssignmentId = assignmentId,
            Title = Input.Optional(title, 300),
            StorageKey = key,
            FileName = UploadValidator.CleanFileName(file.FileName),
            ContentType = UploadValidator.ContentTypeFor(file.FileName),
            SizeBytes = file.Length
        };
        if (attachment.Title.Length == 0) attachment.Title = attachment.FileName;
        db.AssignmentAttachments.Add(attachment);
        await db.SaveChangesAsync(ct);
        return ToAttachmentDto(attachment);
    }

    public async Task DeleteAttachmentAsync(
        Guid teacherId, Guid assignmentId, Guid attachmentId, CancellationToken ct = default)
    {
        var assignment = await db.Assignments.AsNoTracking()
            .SingleOrDefaultAsync(a => a.Id == assignmentId, ct)
            ?? throw AppException.NotFound("Assignment not found.");
        await access.RequireOwnerAsync(teacherId, assignment.CourseId, ct);
        var attachment = await db.AssignmentAttachments
            .SingleOrDefaultAsync(a => a.Id == attachmentId && a.AssignmentId == assignmentId, ct)
            ?? throw AppException.NotFound("Attachment not found.");
        db.AssignmentAttachments.Remove(attachment);
        await db.SaveChangesAsync(ct);
        await storage.TryDeleteAsync(attachment.StorageKey);
    }

    public async Task<(Stream Content, string ContentType, string FileName)> OpenAttachmentAsync(
        Guid userId, Guid attachmentId, CancellationToken ct = default)
    {
        var attachment = await db.AssignmentAttachments.AsNoTracking()
            .SingleOrDefaultAsync(a => a.Id == attachmentId, ct)
            ?? throw AppException.NotFound("Attachment not found.");
        var assignment = await db.Assignments.AsNoTracking()
            .SingleAsync(a => a.Id == attachment.AssignmentId, ct);
        await access.RequireCanViewAsync(userId, assignment.CourseId, ct);
        return (await storage.OpenReadAsync(attachment.StorageKey, ct),
            attachment.ContentType, attachment.FileName);
    }

    private static AssignmentAttachmentDto ToAttachmentDto(AssignmentAttachment a)
        => new(a.Id, a.AssignmentId, a.Title, a.FileName, a.ContentType, a.SizeBytes,
            $"/api/assignment-attachments/{a.Id}/download", a.CreatedAt);

    private async Task<AssignmentSubmission> RequireSubmissionAsync(Guid submissionId, CancellationToken ct)
        => await db.AssignmentSubmissions.AsNoTracking().SingleOrDefaultAsync(s => s.Id == submissionId, ct)
            ?? throw AppException.NotFound("Submission not found.");

    private async Task RequireSubmissionAccessAsync(Guid userId, AssignmentSubmission submission, CancellationToken ct)
    {
        if (submission.StudentUserId == userId) return;
        var assignment = await db.Assignments.AsNoTracking().SingleAsync(a => a.Id == submission.AssignmentId, ct);
        await access.RequireOwnerAsync(userId, assignment.CourseId, ct);
    }

    private static void ApplyRequest(Assignment assignment, AssignmentRequest request)
    {
        if (request.MaxPoints <= 0) throw AppException.BadRequest("Max points must be positive.");
        assignment.Title = Input.Required(request.Title, "Assignment title", 200);
        assignment.Instructions = Input.Optional(request.Instructions, 5000);
        assignment.DueAt = Input.Utc(request.DueAt);
        assignment.MaxPoints = request.MaxPoints;
        assignment.Status = request.Status;
    }

    private async Task<List<AssignmentDto>> ToDtosAsync(List<Assignment> assignments, Guid userId, CancellationToken ct)
    {
        if (assignments.Count == 0) return [];
        var assignmentIds = assignments.Select(a => a.Id).ToList();
        var courseIds = assignments.Select(a => a.CourseId).Distinct().ToList();
        var courses = await db.Courses.AsNoTracking().Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.Title, ct);
        var counts = await db.AssignmentSubmissions.AsNoTracking()
            .Where(s => assignmentIds.Contains(s.AssignmentId))
            .GroupBy(s => s.AssignmentId).Select(g => new { AssignmentId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.AssignmentId, x => x.Count, ct);
        var attachments = await db.AssignmentAttachments.AsNoTracking()
            .Where(a => assignmentIds.Contains(a.AssignmentId)).OrderBy(a => a.CreatedAt).ToListAsync(ct);
        var mine = await db.AssignmentSubmissions.AsNoTracking()
            .Where(s => s.StudentUserId == userId && assignmentIds.Contains(s.AssignmentId))
            .ToDictionaryAsync(s => s.AssignmentId, ct);

        var result = new List<AssignmentDto>();
        foreach (var assignment in assignments)
        {
            SubmissionDto? mySubmission = null;
            if (mine.TryGetValue(assignment.Id, out var submission))
                mySubmission = await ToSubmissionDtoAsync(submission, ct);
            result.Add(new AssignmentDto(
                assignment.Id, assignment.CourseId, courses.GetValueOrDefault(assignment.CourseId, ""),
                assignment.Title, assignment.Instructions, assignment.DueAt, assignment.MaxPoints,
                assignment.Status, counts.GetValueOrDefault(assignment.Id), mySubmission,
                assignment.CreatedAt, assignment.UpdatedAt,
                attachments.Where(a => a.AssignmentId == assignment.Id).Select(ToAttachmentDto).ToList()));
        }
        return result;
    }

    private async Task<SubmissionDto> ToSubmissionDtoAsync(AssignmentSubmission submission, CancellationToken ct)
    {
        var assignment = await db.Assignments.AsNoTracking().SingleAsync(a => a.Id == submission.AssignmentId, ct);
        var course = await db.Courses.AsNoTracking().SingleAsync(c => c.Id == assignment.CourseId, ct);
        var student = await db.Users.AsNoTracking().SingleOrDefaultAsync(u => u.Id == submission.StudentUserId, ct);
        var groupId = await db.Enrollments.AsNoTracking()
            .Where(e => e.CourseId == course.Id && e.StudentUserId == submission.StudentUserId)
            .Select(e => (Guid?)e.GroupId).SingleOrDefaultAsync(ct);
        var groupName = groupId.HasValue
            ? await db.StudyGroups.AsNoTracking().Where(g => g.Id == groupId.Value)
                .Select(g => g.Name).SingleOrDefaultAsync(ct)
            : null;
        return new SubmissionDto(
            submission.Id, assignment.Id, course.Id, course.Title, assignment.Title,
            submission.StudentUserId, student?.DisplayName ?? "", student?.Email ?? "",
            submission.FileName, submission.ContentType, submission.SizeBytes, submission.Note,
            submission.SubmittedAt, submission.IsLate, submission.Status, submission.Score,
            assignment.MaxPoints, submission.Feedback, submission.GradedAt,
            $"/api/submissions/{submission.Id}/download", groupName);
    }
}
