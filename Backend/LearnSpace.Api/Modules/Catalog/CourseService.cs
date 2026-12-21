using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Common.Storage;
using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Content;
using LearnSpace.Api.Modules.Groups;
using LearnSpace.Api.Modules.Identity;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Catalog;

public class CourseService(AppDbContext db, IUserLookup users, IStorageService storage, UploadValidator uploads)
{
    public async Task<List<CourseDto>> ListPublishedAsync(
        Guid? currentUserId, string? search, Guid? subjectId, Guid? levelId, Guid? teacherId, CancellationToken ct = default)
    {
        var query = db.Courses.AsNoTracking().Where(c => c.Status == CourseStatus.Published);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var wanted = search.Trim().ToLower();
            query = query.Where(c => c.Title.ToLower().Contains(wanted) || c.Description.ToLower().Contains(wanted));
        }
        if (subjectId.HasValue) query = query.Where(c => c.SubjectId == subjectId.Value);
        if (levelId.HasValue) query = query.Where(c => c.LevelId == levelId.Value);
        if (teacherId.HasValue) query = query.Where(c => c.TeacherId == teacherId.Value);
        var courses = await query.OrderBy(c => c.Title).ToListAsync(ct);
        return await ToDtosAsync(courses, currentUserId, ct);
    }

    public async Task<List<CourseDto>> ListMineAsync(Guid teacherId, CancellationToken ct = default)
    {
        var courses = await db.Courses.AsNoTracking().Where(c => c.TeacherId == teacherId)
            .OrderByDescending(c => c.UpdatedAt).ToListAsync(ct);
        return await ToDtosAsync(courses, teacherId, ct);
    }

    public async Task<List<CourseDto>> ListPublishedByTeacherAsync(Guid teacherId, Guid? currentUserId, CancellationToken ct = default)
    {
        var courses = await db.Courses.AsNoTracking()
            .Where(c => c.TeacherId == teacherId && c.Status == CourseStatus.Published)
            .OrderBy(c => c.Title).ToListAsync(ct);
        return await ToDtosAsync(courses, currentUserId, ct);
    }

    public async Task<CourseDto> GetAsync(Guid courseId, Guid? currentUserId, CancellationToken ct = default)
    {
        var course = await db.Courses.AsNoTracking().SingleOrDefaultAsync(c => c.Id == courseId, ct)
            ?? throw AppException.NotFound("Course not found.");
        if (course.Status == CourseStatus.Draft && course.TeacherId != currentUserId)
            throw AppException.NotFound("Course not found.");
        return (await ToDtosAsync([course], currentUserId, ct))[0];
    }

    public async Task<CourseDto> CreateAsync(Guid teacherId, CreateCourseRequest request, CancellationToken ct = default)
    {
        await ValidateCatalogAsync(request.SubjectId, request.LevelId, ct);
        Input.DateRange(request.StartDate, request.EndDate);
        if (request.GroupCapacity < 1) throw AppException.BadRequest("Group capacity must be positive.");
        var schedules = NormalizeSchedules(request.Schedules);

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var course = new Course
        {
            TeacherId = teacherId,
            SubjectId = request.SubjectId,
            LevelId = request.LevelId,
            Title = Input.Required(request.Title, "Course title", 200),
            Description = Input.Required(request.Description, "Course description", 5000),
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            Status = CourseStatus.Draft
        };
        db.Courses.Add(course);
        await db.SaveChangesAsync(ct);

        var group = new StudyGroup
        {
            CourseId = course.Id,
            TeacherId = teacherId,
            Name = Input.OptionalNullable(request.GroupName, 160) ?? "Main group",
            Capacity = request.GroupCapacity,
            IsDefault = true,
            Status = GroupStatus.Active
        };
        db.StudyGroups.Add(group);
        await db.SaveChangesAsync(ct);
        AddSchedules(group.Id, schedules);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return await GetAsync(course.Id, teacherId, ct);
    }

    public async Task<CourseDto> UpdateAsync(Guid teacherId, Guid courseId, UpdateCourseRequest request, CancellationToken ct = default)
    {
        var course = await RequireOwnedCourseAsync(teacherId, courseId, ct);
        await ValidateCatalogAsync(request.SubjectId, request.LevelId, ct);
        Input.DateRange(request.StartDate, request.EndDate);
        course.Title = Input.Required(request.Title, "Course title", 200);
        course.Description = Input.Required(request.Description, "Course description", 5000);
        course.SubjectId = request.SubjectId;
        course.LevelId = request.LevelId;
        course.StartDate = request.StartDate;
        course.EndDate = request.EndDate;
        await db.SaveChangesAsync(ct);
        return await GetAsync(course.Id, teacherId, ct);
    }

    public async Task<CourseDto> SetStatusAsync(Guid teacherId, Guid courseId, CourseStatus status, CancellationToken ct = default)
    {
        var course = await RequireOwnedCourseAsync(teacherId, courseId, ct);
        course.Status = status;
        await db.SaveChangesAsync(ct);
        return await GetAsync(course.Id, teacherId, ct);
    }

    public async Task<CourseDto> UploadCoverAsync(Guid teacherId, Guid courseId, IFormFile file, CancellationToken ct = default)
    {
        uploads.Validate(file, UploadKinds.Image);
        var course = await RequireOwnedCourseAsync(teacherId, courseId, ct);
        await using var stream = file.OpenReadStream();
        var newKey = await storage.SaveAsync(stream, file.FileName, ct);
        var oldKey = course.CoverKey;
        try
        {
            course.CoverKey = newKey;
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            await storage.TryDeleteAsync(newKey);
            throw;
        }
        if (oldKey is not null) await storage.TryDeleteAsync(oldKey);
        return await GetAsync(course.Id, teacherId, ct);
    }

    public async Task<(Stream Content, string ContentType)> OpenCoverAsync(Guid courseId, Guid? currentUserId, CancellationToken ct = default)
    {
        var course = await db.Courses.AsNoTracking().SingleOrDefaultAsync(c => c.Id == courseId, ct)
            ?? throw AppException.NotFound("Course not found.");
        if (course.Status == CourseStatus.Draft && course.TeacherId != currentUserId)
            throw AppException.NotFound("Course not found.");
        if (course.CoverKey is null) throw AppException.NotFound("This course has no cover image.");
        return (await storage.OpenReadAsync(course.CoverKey, ct), UploadValidator.ContentTypeFor(course.CoverKey));
    }

    public async Task<List<GroupDto>> ListGroupsAsync(Guid courseId, CancellationToken ct = default)
    {
        if (!await db.Courses.AnyAsync(c => c.Id == courseId, ct))
            throw AppException.NotFound("Course not found.");
        var groups = await db.StudyGroups.AsNoTracking().Where(g => g.CourseId == courseId)
            .OrderByDescending(g => g.IsDefault).ThenBy(g => g.Name).ToListAsync(ct);
        return await ToGroupDtosAsync(groups, ct);
    }

    public async Task<GroupDto> CreateGroupAsync(Guid teacherId, Guid courseId, GroupRequest request, CancellationToken ct = default)
    {
        await RequireOwnedCourseAsync(teacherId, courseId, ct);
        var schedules = NormalizeSchedules(request.Schedules);
        if (request.Capacity < 1) throw AppException.BadRequest("Group capacity must be positive.");
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        if (request.IsDefault)
            await db.StudyGroups.Where(g => g.CourseId == courseId && g.IsDefault)
                .ExecuteUpdateAsync(s => s.SetProperty(g => g.IsDefault, false), ct);
        var group = new StudyGroup
        {
            CourseId = courseId,
            TeacherId = teacherId,
            Name = Input.Required(request.Name, "Group name", 160),
            Capacity = request.Capacity,
            IsDefault = request.IsDefault,
            Status = GroupStatus.Active
        };
        db.StudyGroups.Add(group);
        await db.SaveChangesAsync(ct);
        AddSchedules(group.Id, schedules);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return (await ToGroupDtosAsync([group], ct))[0];
    }

    public async Task<GroupDto> UpdateGroupAsync(Guid teacherId, Guid courseId, Guid groupId, GroupRequest request, CancellationToken ct = default)
    {
        await RequireOwnedCourseAsync(teacherId, courseId, ct);
        var group = await db.StudyGroups.SingleOrDefaultAsync(g => g.Id == groupId && g.CourseId == courseId, ct)
            ?? throw AppException.NotFound("Group not found.");
        var schedules = NormalizeSchedules(request.Schedules);
        if (request.Capacity < 1) throw AppException.BadRequest("Group capacity must be positive.");
        var enrolled = await db.Enrollments.CountAsync(e => e.GroupId == groupId && e.Status == Modules.Enrollments.EnrollmentStatus.Active, ct);
        if (request.Capacity < enrolled)
            throw AppException.Conflict("Group capacity cannot be lower than the number of enrolled students.");

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        if (request.IsDefault)
            await db.StudyGroups.Where(g => g.CourseId == courseId && g.Id != groupId && g.IsDefault)
                .ExecuteUpdateAsync(s => s.SetProperty(g => g.IsDefault, false), ct);
        group.Name = Input.Required(request.Name, "Group name", 160);
        group.Capacity = request.Capacity;
        group.IsDefault = request.IsDefault;
        var oldSchedules = await db.GroupSchedules.Where(s => s.GroupId == groupId).ToListAsync(ct);
        db.GroupSchedules.RemoveRange(oldSchedules);
        AddSchedules(groupId, schedules);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return (await ToGroupDtosAsync([group], ct))[0];
    }

    public async Task<Course> RequireOwnedCourseAsync(Guid teacherId, Guid courseId, CancellationToken ct = default)
    {
        var course = await db.Courses.SingleOrDefaultAsync(c => c.Id == courseId, ct)
            ?? throw AppException.NotFound("Course not found.");
        if (course.TeacherId != teacherId)
            throw AppException.Forbidden("This course belongs to another teacher.");
        return course;
    }

    public async Task<List<CourseDto>> ToDtosAsync(List<Course> courses, Guid? currentUserId, CancellationToken ct = default)
    {
        if (courses.Count == 0) return [];
        var courseIds = courses.Select(c => c.Id).ToList();
        var subjectIds = courses.Select(c => c.SubjectId).Distinct().ToList();
        var levelIds = courses.Where(c => c.LevelId.HasValue).Select(c => c.LevelId!.Value).Distinct().ToList();
        var subjects = await db.Subjects.AsNoTracking().Where(x => subjectIds.Contains(x.Id))
            .ToDictionaryAsync(x => x.Id, x => new CatalogItemDto(x.Id, x.Name), ct);
        var levels = await db.Levels.AsNoTracking().Where(x => levelIds.Contains(x.Id))
            .ToDictionaryAsync(x => x.Id, x => new CatalogItemDto(x.Id, x.Name), ct);
        var teacherNames = await users.GetDisplayNamesAsync(courses.Select(c => c.TeacherId));
        var groups = await db.StudyGroups.AsNoTracking().Where(g => courseIds.Contains(g.CourseId))
            .OrderByDescending(g => g.IsDefault).ThenBy(g => g.Name).ToListAsync(ct);
        var groupDtos = await ToGroupDtosAsync(groups, ct);
        var groupsByCourse = groupDtos.GroupBy(g => g.CourseId).ToDictionary(g => g.Key, g => g.ToList());
        var enrollmentCounts = await db.Enrollments.AsNoTracking()
            .Where(e => courseIds.Contains(e.CourseId) && e.Status == Modules.Enrollments.EnrollmentStatus.Active)
            .GroupBy(e => e.CourseId).Select(g => new { CourseId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.CourseId, x => x.Count, ct);
        var lectureCounts = await db.Lectures.AsNoTracking()
            .Where(l => courseIds.Contains(l.CourseId) && l.Status == LectureStatus.Published)
            .GroupBy(l => l.CourseId).Select(g => new { CourseId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.CourseId, x => x.Count, ct);

        var myEnrollments = currentUserId.HasValue
            ? await db.Enrollments.AsNoTracking()
                .Where(e => e.StudentUserId == currentUserId.Value && courseIds.Contains(e.CourseId)
                    && e.Status == Modules.Enrollments.EnrollmentStatus.Active)
                .ToDictionaryAsync(e => e.CourseId, e => e, ct)
            : new Dictionary<Guid, Modules.Enrollments.Enrollment>();
        var completedByCourse = new Dictionary<Guid, int>();
        if (currentUserId.HasValue && myEnrollments.Count > 0)
        {
            completedByCourse = await (from progress in db.LectureProgress.AsNoTracking()
                                       join lecture in db.Lectures.AsNoTracking() on progress.LectureId equals lecture.Id
                                       where progress.StudentUserId == currentUserId.Value && progress.IsCompleted
                                             && courseIds.Contains(lecture.CourseId) && lecture.Status == LectureStatus.Published
                                       group progress by lecture.CourseId into g
                                       select new { CourseId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.CourseId, x => x.Count, ct);
        }

        return courses.Select(course =>
        {
            var lectureCount = lectureCounts.GetValueOrDefault(course.Id);
            var completed = completedByCourse.GetValueOrDefault(course.Id);
            var progress = lectureCount == 0 ? 0 : (int)Math.Round(completed * 100.0 / lectureCount);
            myEnrollments.TryGetValue(course.Id, out var enrollment);
            return new CourseDto(
                course.Id, course.TeacherId, teacherNames.GetValueOrDefault(course.TeacherId, ""),
                course.Title, course.Description,
                subjects.GetValueOrDefault(course.SubjectId, new CatalogItemDto(course.SubjectId, "")),
                course.LevelId.HasValue ? levels.GetValueOrDefault(course.LevelId.Value) : null,
                course.Status,
                course.CoverKey is null ? null : $"/api/courses/{course.Id}/cover",
                course.StartDate, course.EndDate,
                groupsByCourse.GetValueOrDefault(course.Id, []),
                enrollmentCounts.GetValueOrDefault(course.Id), lectureCount,
                enrollment is not null, enrollment?.GroupId, progress,
                course.CreatedAt, course.UpdatedAt);
        }).ToList();
    }

    public async Task<List<GroupDto>> ToGroupDtosAsync(List<StudyGroup> groups, CancellationToken ct = default)
    {
        if (groups.Count == 0) return [];
        var groupIds = groups.Select(g => g.Id).ToList();
        var schedules = await db.GroupSchedules.AsNoTracking().Where(s => groupIds.Contains(s.GroupId))
            .OrderBy(s => s.DayOfWeek).ThenBy(s => s.StartTime).ToListAsync(ct);
        var schedulesByGroup = schedules.GroupBy(s => s.GroupId)
            .ToDictionary(g => g.Key, g => g.Select(s => new ScheduleDto(s.Id, s.DayOfWeek, s.StartTime, s.EndTime)).ToList());
        var counts = await db.Enrollments.AsNoTracking()
            .Where(e => groupIds.Contains(e.GroupId) && e.Status == Modules.Enrollments.EnrollmentStatus.Active)
            .GroupBy(e => e.GroupId).Select(g => new { GroupId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.GroupId, x => x.Count, ct);
        return groups.Select(g => new GroupDto(
            g.Id, g.CourseId, g.Name, g.Capacity, g.IsDefault, g.Status,
            counts.GetValueOrDefault(g.Id), schedulesByGroup.GetValueOrDefault(g.Id, []))).ToList();
    }

    private async Task ValidateCatalogAsync(Guid subjectId, Guid? levelId, CancellationToken ct)
    {
        Input.RequiredId(subjectId, "Subject");
        if (!await db.Subjects.AnyAsync(x => x.Id == subjectId, ct))
            throw AppException.NotFound("Subject not found.");
        if (levelId.HasValue && !await db.Levels.AnyAsync(x => x.Id == levelId.Value, ct))
            throw AppException.NotFound("Level not found.");
    }

    private static List<ScheduleRequest> NormalizeSchedules(List<ScheduleRequest>? schedules)
    {
        var result = schedules ?? [];
        foreach (var schedule in result)
            if (schedule.EndTime <= schedule.StartTime)
                throw AppException.BadRequest("Schedule end time must follow start time.");
        return result;
    }

    private void AddSchedules(Guid groupId, List<ScheduleRequest> schedules)
    {
        db.GroupSchedules.AddRange(schedules.Select(s => new GroupSchedule
        {
            GroupId = groupId,
            DayOfWeek = s.DayOfWeek,
            StartTime = s.StartTime,
            EndTime = s.EndTime
        }));
    }
}
