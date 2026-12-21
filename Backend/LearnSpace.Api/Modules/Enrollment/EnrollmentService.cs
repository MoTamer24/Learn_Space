using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Catalog;
using LearnSpace.Api.Modules.Content;
using LearnSpace.Api.Modules.Groups;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Enrollments;

public class EnrollmentService(AppDbContext db, CourseService courses)
{
    public Task<bool> IsEnrolledAsync(Guid studentUserId, Guid courseId, CancellationToken ct = default)
        => db.Enrollments.AnyAsync(e => e.CourseId == courseId && e.StudentUserId == studentUserId
            && e.Status == EnrollmentStatus.Active, ct);

    public async Task<bool> IsOwnerAsync(Guid userId, Guid courseId, CancellationToken ct = default)
        => await db.Courses.AnyAsync(c => c.Id == courseId && c.TeacherId == userId, ct);

    public async Task<Course> RequireCourseAsync(Guid courseId, CancellationToken ct = default)
        => await db.Courses.AsNoTracking().SingleOrDefaultAsync(c => c.Id == courseId, ct)
            ?? throw AppException.NotFound("Course not found.");

    public async Task<Course> RequireOwnerAsync(Guid teacherId, Guid courseId, CancellationToken ct = default)
    {
        var course = await RequireCourseAsync(courseId, ct);
        if (course.TeacherId != teacherId)
            throw AppException.Forbidden("This course belongs to another teacher.");
        return course;
    }

    public async Task<Course> RequireCanViewAsync(Guid userId, Guid courseId, CancellationToken ct = default)
    {
        var course = await RequireCourseAsync(courseId, ct);
        if (course.TeacherId == userId || await IsEnrolledAsync(userId, courseId, ct))
            return course;
        throw AppException.Forbidden("You must be enrolled in this course.");
    }

    public async Task<(EnrollmentDto Enrollment, bool Created)> EnrollAsync(
        Guid studentUserId, Guid courseId, EnrollRequest request, CancellationToken ct = default)
    {
        var course = await RequireCourseAsync(courseId, ct);
        if (course.Status != CourseStatus.Published)
            throw AppException.Conflict("You can only enroll in a published course.");

        var existing = await db.Enrollments.AsNoTracking()
            .SingleOrDefaultAsync(e => e.CourseId == courseId && e.StudentUserId == studentUserId, ct);
        if (existing is not null) return (ToDto(existing), false);

        var groupQuery = db.StudyGroups.AsNoTracking()
            .Where(g => g.CourseId == courseId && g.Status == GroupStatus.Active);
        var group = request.GroupId.HasValue
            ? await groupQuery.SingleOrDefaultAsync(g => g.Id == request.GroupId.Value, ct)
            : await groupQuery.OrderByDescending(g => g.IsDefault).ThenBy(g => g.Name).FirstOrDefaultAsync(ct);
        if (group is null)
            throw AppException.NotFound(request.GroupId.HasValue ? "Group not found in this course." : "This course has no active group.");

        var enrolledCount = await db.Enrollments.CountAsync(
            e => e.GroupId == group.Id && e.Status == EnrollmentStatus.Active, ct);
        if (enrolledCount >= group.Capacity)
            throw AppException.Conflict("This group is full. Choose another group.");

        var enrollment = new Enrollment
        {
            CourseId = courseId,
            GroupId = group.Id,
            StudentUserId = studentUserId,
            Status = EnrollmentStatus.Active,
            EnrolledAt = DateTime.UtcNow
        };
        db.Enrollments.Add(enrollment);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            db.Entry(enrollment).State = EntityState.Detached;
            var winner = await db.Enrollments.AsNoTracking()
                .SingleOrDefaultAsync(e => e.CourseId == courseId && e.StudentUserId == studentUserId, ct);
            if (winner is null) throw;
            return (ToDto(winner), false);
        }
        return (ToDto(enrollment), true);
    }

    public async Task<List<MyEnrollmentDto>> GetMineAsync(Guid studentUserId, CancellationToken ct = default)
    {
        var enrollments = await db.Enrollments.AsNoTracking()
            .Where(e => e.StudentUserId == studentUserId && e.Status == EnrollmentStatus.Active)
            .OrderByDescending(e => e.EnrolledAt).ToListAsync(ct);
        if (enrollments.Count == 0) return [];
        var courseEntities = await db.Courses.AsNoTracking()
            .Where(c => enrollments.Select(e => e.CourseId).Contains(c.Id)).ToListAsync(ct);
        var courseDtos = (await courses.ToDtosAsync(courseEntities, studentUserId, ct)).ToDictionary(c => c.Id);
        return enrollments
            .Where(e => courseDtos.ContainsKey(e.CourseId))
            .Select(e =>
            {
                var course = courseDtos[e.CourseId];
                var group = course.Groups.Single(g => g.Id == e.GroupId);
                return new MyEnrollmentDto(e.Id, e.EnrolledAt, group, course);
            }).ToList();
    }

    public async Task<List<CourseStudentDto>> GetCourseStudentsAsync(Guid teacherId, Guid courseId, CancellationToken ct = default)
    {
        await RequireOwnerAsync(teacherId, courseId, ct);
        var rows = await (from enrollment in db.Enrollments.AsNoTracking()
                          join user in db.Users.AsNoTracking() on enrollment.StudentUserId equals user.Id
                          join cohort in db.StudyGroups.AsNoTracking() on enrollment.GroupId equals cohort.Id
                          where enrollment.CourseId == courseId && enrollment.Status == EnrollmentStatus.Active
                          orderby user.DisplayName
                          select new
                          {
                              enrollment.StudentUserId,
                              user.DisplayName,
                              Email = user.Email ?? "",
                              enrollment.GroupId,
                              GroupName = cohort.Name,
                              enrollment.EnrolledAt
                          }).ToListAsync(ct);
        var lectureCount = await db.Lectures.CountAsync(
            l => l.CourseId == courseId && l.Status == LectureStatus.Published, ct);
        var completed = await (from progress in db.LectureProgress.AsNoTracking()
                               join lecture in db.Lectures.AsNoTracking() on progress.LectureId equals lecture.Id
                               where lecture.CourseId == courseId && lecture.Status == LectureStatus.Published && progress.IsCompleted
                               group progress by progress.StudentUserId into g
                               select new { StudentUserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.StudentUserId, x => x.Count, ct);
        return rows.Select(row => new CourseStudentDto(
            row.StudentUserId, row.DisplayName, row.Email, row.GroupId, row.GroupName, row.EnrolledAt,
            lectureCount == 0 ? 0 : (int)Math.Round(completed.GetValueOrDefault(row.StudentUserId) * 100.0 / lectureCount))).ToList();
    }

    private static EnrollmentDto ToDto(Enrollment e)
        => new(e.Id, e.CourseId, e.GroupId, e.StudentUserId, e.Status, e.EnrolledAt);
}
