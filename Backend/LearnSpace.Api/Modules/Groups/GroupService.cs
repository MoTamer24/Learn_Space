using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Groups;

public class GroupService(AppDbContext db)
{
    public async Task<List<ClassSessionDto>> ListSessionsAsync(Guid teacherId, Guid courseId, Guid groupId, CancellationToken ct = default)
    {
        await RequireOwnedGroupAsync(teacherId, courseId, groupId, ct);
        return await SessionQuery().Where(x => x.GroupId == groupId)
            .OrderBy(x => x.Date).ThenBy(x => x.StartTime).ToListAsync(ct);
    }

    public async Task<ClassSessionDto> CreateSessionAsync(
        Guid teacherId, Guid courseId, Guid groupId, ClassSessionRequest request, CancellationToken ct = default)
    {
        await RequireOwnedGroupAsync(teacherId, courseId, groupId, ct);
        if (request.DurationMin < 1) throw AppException.BadRequest("Session duration must be positive.");
        if (request.LectureId.HasValue && !await db.Lectures.AnyAsync(l => l.Id == request.LectureId.Value && l.CourseId == courseId, ct))
            throw AppException.NotFound("Lecture not found in this course.");
        var session = new ClassSession
        {
            GroupId = groupId,
            LectureId = request.LectureId,
            Date = request.Date,
            StartTime = request.StartTime,
            DurationMin = request.DurationMin,
            Status = request.Status
        };
        db.ClassSessions.Add(session);
        await db.SaveChangesAsync(ct);
        return await SessionQuery().SingleAsync(x => x.Id == session.Id, ct);
    }

    public async Task<List<ClassSessionDto>> TeacherScheduleAsync(Guid teacherId, CancellationToken ct = default)
        => await (from session in db.ClassSessions.AsNoTracking()
                  join cohort in db.StudyGroups.AsNoTracking() on session.GroupId equals cohort.Id
                  join course in db.Courses.AsNoTracking() on cohort.CourseId equals course.Id
                  where cohort.TeacherId == teacherId
                  orderby session.Date, session.StartTime
                  select new ClassSessionDto(
                      session.Id, cohort.Id, course.Id, course.Title, cohort.Name, session.LectureId,
                      session.Date, session.StartTime, session.DurationMin, session.Status)).ToListAsync(ct);

    private IQueryable<ClassSessionDto> SessionQuery()
        => from session in db.ClassSessions.AsNoTracking()
           join cohort in db.StudyGroups.AsNoTracking() on session.GroupId equals cohort.Id
           join course in db.Courses.AsNoTracking() on cohort.CourseId equals course.Id
           select new ClassSessionDto(
               session.Id, cohort.Id, course.Id, course.Title, cohort.Name, session.LectureId,
               session.Date, session.StartTime, session.DurationMin, session.Status);

    private async Task<StudyGroup> RequireOwnedGroupAsync(Guid teacherId, Guid courseId, Guid groupId, CancellationToken ct)
    {
        var group = await db.StudyGroups.SingleOrDefaultAsync(g => g.Id == groupId && g.CourseId == courseId, ct)
            ?? throw AppException.NotFound("Group not found.");
        if (group.TeacherId != teacherId)
            throw AppException.Forbidden("This group belongs to another teacher.");
        return group;
    }
}
