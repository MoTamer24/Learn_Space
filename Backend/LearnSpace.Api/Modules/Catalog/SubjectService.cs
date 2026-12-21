using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Catalog;

public class SubjectService(AppDbContext db)
{
    public async Task<List<CatalogItemDto>> GetSubjectsAsync(CancellationToken ct = default)
        => await db.Subjects.AsNoTracking().OrderBy(x => x.Name)
            .Select(x => new CatalogItemDto(x.Id, x.Name)).ToListAsync(ct);

    public async Task<List<CatalogItemDto>> GetLevelsAsync(CancellationToken ct = default)
        => await db.Levels.AsNoTracking().OrderBy(x => x.Name)
            .Select(x => new CatalogItemDto(x.Id, x.Name)).ToListAsync(ct);

    public async Task<List<SubjectLevelDto>> GetSubjectLevelsAsync(CancellationToken ct = default)
        => await (from link in db.SubjectLevels.AsNoTracking()
                  join subject in db.Subjects.AsNoTracking() on link.SubjectId equals subject.Id
                  join level in db.Levels.AsNoTracking() on link.LevelId equals level.Id
                  orderby subject.Name, level.Name
                  select new SubjectLevelDto(link.Id, new CatalogItemDto(subject.Id, subject.Name), new CatalogItemDto(level.Id, level.Name)))
            .ToListAsync(ct);

    public async Task<CatalogItemDto> AddSubjectAsync(CatalogNameRequest request, CancellationToken ct = default)
    {
        var name = Input.Required(request.Name, "Subject name", 120);
        if (await db.Subjects.AnyAsync(x => x.Name.ToLower() == name.ToLower(), ct))
            throw AppException.Conflict("Subject already exists.");
        var item = new Subject { Name = name };
        db.Subjects.Add(item);
        await db.SaveChangesAsync(ct);
        return new CatalogItemDto(item.Id, item.Name);
    }

    public async Task<CatalogItemDto> AddLevelAsync(CatalogNameRequest request, CancellationToken ct = default)
    {
        var name = Input.Required(request.Name, "Level name", 120);
        if (await db.Levels.AnyAsync(x => x.Name.ToLower() == name.ToLower(), ct))
            throw AppException.Conflict("Level already exists.");
        var item = new Level { Name = name };
        db.Levels.Add(item);
        await db.SaveChangesAsync(ct);
        return new CatalogItemDto(item.Id, item.Name);
    }

    public async Task<SubjectLevelDto> AddSubjectLevelAsync(SubjectLevelRequest request, CancellationToken ct = default)
    {
        var subject = await db.Subjects.AsNoTracking().SingleOrDefaultAsync(x => x.Id == request.SubjectId, ct)
            ?? throw AppException.NotFound("Subject not found.");
        var level = await db.Levels.AsNoTracking().SingleOrDefaultAsync(x => x.Id == request.LevelId, ct)
            ?? throw AppException.NotFound("Level not found.");
        if (await db.SubjectLevels.AnyAsync(x => x.SubjectId == subject.Id && x.LevelId == level.Id, ct))
            throw AppException.Conflict("Subject and level are already linked.");
        var item = new SubjectLevel { SubjectId = subject.Id, LevelId = level.Id };
        db.SubjectLevels.Add(item);
        await db.SaveChangesAsync(ct);
        return new SubjectLevelDto(item.Id, new CatalogItemDto(subject.Id, subject.Name), new CatalogItemDto(level.Id, level.Name));
    }
}
