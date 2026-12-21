using LearnSpace.Api.Common;
using LearnSpace.Api.Modules.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LearnSpace.Api.Modules.Groups;

[ApiController, Route("api/courses/{courseId:guid}/groups/{groupId:guid}/sessions")]
[Authorize(Roles = AppRoles.Teacher)]
public class GroupsController(GroupService groups) : ControllerBase
{
    [HttpGet]
    public Task<List<ClassSessionDto>> List(Guid courseId, Guid groupId, CancellationToken ct)
        => groups.ListSessionsAsync(User.GetUserId(), courseId, groupId, ct);

    [HttpPost]
    public async Task<ActionResult<ClassSessionDto>> Create(
        Guid courseId, Guid groupId, ClassSessionRequest request, CancellationToken ct)
    {
        var session = await groups.CreateSessionAsync(User.GetUserId(), courseId, groupId, request, ct);
        return Created($"/api/courses/{courseId}/groups/{groupId}/sessions/{session.Id}", session);
    }
}
