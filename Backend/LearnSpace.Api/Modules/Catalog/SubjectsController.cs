using LearnSpace.Api.Modules.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LearnSpace.Api.Modules.Catalog;

[ApiController, Route("api/catalog")]
public class SubjectsController(SubjectService service) : ControllerBase
{
    [HttpGet("subjects")]
    public Task<List<CatalogItemDto>> Subjects(CancellationToken ct) => service.GetSubjectsAsync(ct);

    [HttpPost("subjects"), Authorize(Roles = AppRoles.Admin)]
    public async Task<ActionResult<CatalogItemDto>> AddSubject(CatalogNameRequest request, CancellationToken ct)
    {
        var item = await service.AddSubjectAsync(request, ct);
        return Created($"/api/catalog/subjects/{item.Id}", item);
    }

    [HttpGet("levels")]
    public Task<List<CatalogItemDto>> Levels(CancellationToken ct) => service.GetLevelsAsync(ct);

    [HttpPost("levels"), Authorize(Roles = AppRoles.Admin)]
    public async Task<ActionResult<CatalogItemDto>> AddLevel(CatalogNameRequest request, CancellationToken ct)
    {
        var item = await service.AddLevelAsync(request, ct);
        return Created($"/api/catalog/levels/{item.Id}", item);
    }

    [HttpGet("subject-levels")]
    public Task<List<SubjectLevelDto>> SubjectLevels(CancellationToken ct) => service.GetSubjectLevelsAsync(ct);

    [HttpPost("subject-levels"), Authorize(Roles = AppRoles.Admin)]
    public async Task<ActionResult<SubjectLevelDto>> AddSubjectLevel(SubjectLevelRequest request, CancellationToken ct)
    {
        var item = await service.AddSubjectLevelAsync(request, ct);
        return Created($"/api/catalog/subject-levels/{item.Id}", item);
    }
}
