using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Common.Storage;
using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Identity;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Catalog;

public class TeacherService(
    AppDbContext db,
    IUserLookup users,
    IStorageService storage,
    UploadValidator uploads,
    CourseService courses)
{
    public async Task<List<TeacherDto>> ListAsync(string? search, Guid? subjectId, CancellationToken ct = default)
    {
        var profiles = await db.TeacherProfiles.AsNoTracking().ToListAsync(ct);
        if (subjectId.HasValue)
        {
            var teacherIds = await db.TeacherSubjects.AsNoTracking()
                .Where(x => x.SubjectId == subjectId.Value).Select(x => x.TeacherId).ToListAsync(ct);
            profiles = profiles.Where(p => teacherIds.Contains(p.UserId)).ToList();
        }
        var dtos = await ToDtosAsync(profiles, ct);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var wanted = search.Trim().ToLower();
            dtos = dtos.Where(t => t.DisplayName.ToLower().Contains(wanted)
                || t.Bio.ToLower().Contains(wanted)
                || t.Subjects.Any(s => s.Name.ToLower().Contains(wanted))).ToList();
        }
        return dtos.OrderBy(t => t.DisplayName).ToList();
    }

    public async Task<TeacherDetailDto> GetAsync(Guid teacherId, Guid? currentUserId, CancellationToken ct = default)
    {
        var profile = await db.TeacherProfiles.AsNoTracking().SingleOrDefaultAsync(p => p.UserId == teacherId, ct)
            ?? throw AppException.NotFound("Teacher not found.");
        var teacher = (await ToDtosAsync([profile], ct))[0];
        var published = await courses.ListPublishedByTeacherAsync(teacherId, currentUserId, ct);
        return new TeacherDetailDto(teacher, published);
    }

    public async Task<TeacherDto> UpdateProfileAsync(Guid teacherId, UpdateTeacherProfileRequest request, CancellationToken ct = default)
    {
        var subjectIds = Input.Ids(request.SubjectIds);
        var levelIds = Input.Ids(request.LevelIds);
        if (await db.Subjects.CountAsync(x => subjectIds.Contains(x.Id), ct) != subjectIds.Count)
            throw AppException.NotFound("One or more subjects were not found.");
        if (await db.Levels.CountAsync(x => levelIds.Contains(x.Id), ct) != levelIds.Count)
            throw AppException.NotFound("One or more levels were not found.");

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var user = await db.Users.SingleOrDefaultAsync(x => x.Id == teacherId, ct)
            ?? throw AppException.NotFound("Teacher not found.");
        user.DisplayName = Input.Required(request.DisplayName, "Display name", 100);
        var profile = await GetOrCreateTrackedAsync(teacherId, ct);
        profile.Bio = Input.Optional(request.Bio, 2000);
        profile.TeachingType = request.TeachingType;
        profile.AccentColor = Input.Required(request.AccentColor, "Accent color", 7).ToUpperInvariant();

        var oldSubjects = await db.TeacherSubjects.Where(x => x.TeacherId == teacherId).ToListAsync(ct);
        var oldLevels = await db.TeacherLevels.Where(x => x.TeacherId == teacherId).ToListAsync(ct);
        db.TeacherSubjects.RemoveRange(oldSubjects);
        db.TeacherLevels.RemoveRange(oldLevels);
        db.TeacherSubjects.AddRange(subjectIds.Select(id => new TeacherSubject { TeacherId = teacherId, SubjectId = id }));
        db.TeacherLevels.AddRange(levelIds.Select(id => new TeacherLevel { TeacherId = teacherId, LevelId = id }));
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return (await ToDtosAsync([profile], ct))[0];
    }

    public Task<TeacherDto> UploadLogoAsync(Guid teacherId, IFormFile file, CancellationToken ct = default)
        => UploadImageAsync(teacherId, file, isBanner: false, ct);

    public Task<TeacherDto> UploadBannerAsync(Guid teacherId, IFormFile file, CancellationToken ct = default)
        => UploadImageAsync(teacherId, file, isBanner: true, ct);

    public async Task<(Stream Content, string ContentType)> OpenImageAsync(Guid teacherId, bool banner, CancellationToken ct = default)
    {
        var profile = await db.TeacherProfiles.AsNoTracking().SingleOrDefaultAsync(p => p.UserId == teacherId, ct)
            ?? throw AppException.NotFound("Teacher not found.");
        var key = banner ? profile.BannerKey : profile.LogoKey;
        if (key is null) throw AppException.NotFound(banner ? "This teacher has no banner." : "This teacher has no logo.");
        return (await storage.OpenReadAsync(key, ct), UploadValidator.ContentTypeFor(key));
    }

    private async Task<TeacherDto> UploadImageAsync(Guid teacherId, IFormFile file, bool isBanner, CancellationToken ct)
    {
        uploads.Validate(file, UploadKinds.Image);
        var profile = await GetOrCreateTrackedAsync(teacherId, ct);
        await using var stream = file.OpenReadStream();
        var newKey = await storage.SaveAsync(stream, file.FileName, ct);
        var oldKey = isBanner ? profile.BannerKey : profile.LogoKey;
        try
        {
            if (isBanner) profile.BannerKey = newKey; else profile.LogoKey = newKey;
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            await storage.TryDeleteAsync(newKey);
            throw;
        }
        if (oldKey is not null) await storage.TryDeleteAsync(oldKey);
        return (await ToDtosAsync([profile], ct))[0];
    }

    private async Task<TeacherProfile> GetOrCreateTrackedAsync(Guid teacherId, CancellationToken ct)
    {
        var profile = await db.TeacherProfiles.SingleOrDefaultAsync(p => p.UserId == teacherId, ct);
        if (profile is null)
        {
            profile = new TeacherProfile { UserId = teacherId };
            db.TeacherProfiles.Add(profile);
        }
        return profile;
    }

    private async Task<List<TeacherDto>> ToDtosAsync(List<TeacherProfile> profiles, CancellationToken ct)
    {
        if (profiles.Count == 0) return [];
        var teacherIds = profiles.Select(p => p.UserId).ToList();
        var names = await users.GetDisplayNamesAsync(teacherIds);
        var subjectLinks = await db.TeacherSubjects.AsNoTracking().Where(x => teacherIds.Contains(x.TeacherId)).ToListAsync(ct);
        var levelLinks = await db.TeacherLevels.AsNoTracking().Where(x => teacherIds.Contains(x.TeacherId)).ToListAsync(ct);
        var subjects = await db.Subjects.AsNoTracking()
            .Where(x => subjectLinks.Select(s => s.SubjectId).Contains(x.Id))
            .ToDictionaryAsync(x => x.Id, x => new CatalogItemDto(x.Id, x.Name), ct);
        var levels = await db.Levels.AsNoTracking()
            .Where(x => levelLinks.Select(s => s.LevelId).Contains(x.Id))
            .ToDictionaryAsync(x => x.Id, x => new CatalogItemDto(x.Id, x.Name), ct);
        var courseCounts = await db.Courses.AsNoTracking()
            .Where(c => teacherIds.Contains(c.TeacherId) && c.Status == CourseStatus.Published)
            .GroupBy(c => c.TeacherId).Select(g => new { TeacherId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.TeacherId, x => x.Count, ct);

        return profiles.Select(profile =>
        {
            var teacherSubjects = subjectLinks.Where(x => x.TeacherId == profile.UserId)
                .Select(x => subjects.GetValueOrDefault(x.SubjectId)).Where(x => x is not null).Cast<CatalogItemDto>()
                .OrderBy(x => x.Name).ToList();
            var teacherLevels = levelLinks.Where(x => x.TeacherId == profile.UserId)
                .Select(x => levels.GetValueOrDefault(x.LevelId)).Where(x => x is not null).Cast<CatalogItemDto>()
                .OrderBy(x => x.Name).ToList();
            return new TeacherDto(
                profile.UserId, names.GetValueOrDefault(profile.UserId, ""), profile.Bio, profile.TeachingType,
                profile.AccentColor,
                profile.LogoKey is null ? null : $"/api/teachers/{profile.UserId}/logo",
                profile.BannerKey is null ? null : $"/api/teachers/{profile.UserId}/banner",
                teacherSubjects, teacherLevels, courseCounts.GetValueOrDefault(profile.UserId),
                profile.TeachingType is not null && teacherSubjects.Count > 0 && teacherLevels.Count > 0);
        }).ToList();
    }
}
