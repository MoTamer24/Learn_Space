using LearnSpace.Api.Common;
using LearnSpace.Api.Modules.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LearnSpace.Api.Modules.Catalog;

[ApiController, Route("api/courses")]
public class CoursesController(CourseService courses) : ControllerBase
{
    [HttpGet]
    public Task<List<CourseDto>> List(
        [FromQuery] string? search, [FromQuery] Guid? subjectId,
        [FromQuery] Guid? levelId, [FromQuery] Guid? teacherId, CancellationToken ct)
        => courses.ListPublishedAsync(User.TryGetUserId(), search, subjectId, levelId, teacherId, ct);

    [HttpGet("{id:guid}")]
    public Task<CourseDto> Get(Guid id, CancellationToken ct)
        => courses.GetAsync(id, User.TryGetUserId(), ct);

    [HttpPost, Authorize(Roles = AppRoles.Teacher)]
    public async Task<ActionResult<CourseDto>> Create(CreateCourseRequest request, CancellationToken ct)
    {
        var course = await courses.CreateAsync(User.GetUserId(), request, ct);
        return CreatedAtAction(nameof(Get), new { id = course.Id }, course);
    }

    [HttpPut("{id:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public Task<CourseDto> Update(Guid id, UpdateCourseRequest request, CancellationToken ct)
        => courses.UpdateAsync(User.GetUserId(), id, request, ct);

    [HttpPost("{id:guid}/publish"), Authorize(Roles = AppRoles.Teacher)]
    public Task<CourseDto> Publish(Guid id, CancellationToken ct)
        => courses.SetStatusAsync(User.GetUserId(), id, CourseStatus.Published, ct);

    [HttpPost("{id:guid}/unpublish"), Authorize(Roles = AppRoles.Teacher)]
    public Task<CourseDto> Unpublish(Guid id, CancellationToken ct)
        => courses.SetStatusAsync(User.GetUserId(), id, CourseStatus.Draft, ct);

    [HttpPost("{id:guid}/cover"), Authorize(Roles = AppRoles.Teacher), Consumes("multipart/form-data")]
    public Task<CourseDto> UploadCover(Guid id, IFormFile file, CancellationToken ct)
        => courses.UploadCoverAsync(User.GetUserId(), id, file, ct);

    [HttpGet("{id:guid}/cover")]
    public async Task<IActionResult> Cover(Guid id, CancellationToken ct)
    {
        var (content, contentType) = await courses.OpenCoverAsync(id, User.TryGetUserId(), ct);
        return File(content, contentType);
    }

    [HttpGet("{id:guid}/groups")]
    public Task<List<GroupDto>> Groups(Guid id, CancellationToken ct)
        => courses.ListGroupsAsync(id, ct);

    [HttpPost("{id:guid}/groups"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<ActionResult<GroupDto>> CreateGroup(Guid id, GroupRequest request, CancellationToken ct)
    {
        var group = await courses.CreateGroupAsync(User.GetUserId(), id, request, ct);
        return Created($"/api/courses/{id}/groups/{group.Id}", group);
    }

    [HttpPut("{courseId:guid}/groups/{groupId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public Task<GroupDto> UpdateGroup(Guid courseId, Guid groupId, GroupRequest request, CancellationToken ct)
        => courses.UpdateGroupAsync(User.GetUserId(), courseId, groupId, request, ct);
}
