using LearnSpace.Api.Common;
using LearnSpace.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Identity;

[ApiController, Route("api/identity"), Authorize]
public class IdentityController(AppDbContext db, IdentityService identity) : ControllerBase
{
    [HttpGet("users"), Authorize(Roles = AppRoles.Admin)]
    public Task<List<UserDto>> Users(CancellationToken ct) => identity.ListUsersAsync(ct);

    [HttpPost("users"), Authorize(Roles = AppRoles.Admin)]
    public async Task<ActionResult<UserDto>> CreateUser(CreateIdentityUserRequest request, CancellationToken ct)
    {
        var user = await identity.CreateUserAsync(request, ct);
        return Created($"/api/identity/users/{user.Id}", user);
    }

    [HttpGet("students")]
    public async Task<List<StudentProfileDto>> Students(CancellationToken ct)
    {
        IReadOnlyCollection<Guid>? ids = null;
        var userId = User.GetUserId();
        if (User.IsInRole(AppRoles.Teacher))
        {
            var studentUserIds = await db.Enrollments.AsNoTracking()
                .Where(e => db.Courses.Any(c => c.Id == e.CourseId && c.TeacherId == userId))
                .Select(e => e.StudentUserId).Distinct().ToListAsync(ct);
            ids = await db.Students.AsNoTracking().Where(s => studentUserIds.Contains(s.UserId)).Select(s => s.Id).ToListAsync(ct);
        }
        else if (User.IsInRole(AppRoles.Student))
        {
            var id = await identity.GetStudentIdForUserAsync(userId, ct);
            ids = id.HasValue ? [id.Value] : [];
        }
        else if (User.IsInRole(AppRoles.Parent))
            ids = await identity.GetStudentIdsForParentUserAsync(userId, ct);
        else if (!User.IsInRole(AppRoles.Admin))
            ids = [];
        return await identity.GetStudentsAsync(ids, ct);
    }

    [HttpPost("students"), Authorize(Roles = AppRoles.Admin + "," + AppRoles.Teacher)]
    public async Task<ActionResult<StudentProfileDto>> CreateStudent(CreateStudentRequest request, CancellationToken ct)
    {
        var student = await identity.CreateStudentAsync(request, ct);
        return Created($"/api/identity/students/{student.Id}", student);
    }

    [HttpDelete("students/{id:guid}"), Authorize(Roles = AppRoles.Admin)]
    public async Task<IActionResult> DeleteStudent(Guid id, CancellationToken ct)
    {
        await identity.DeleteStudentAsync(id, ct);
        return NoContent();
    }

    [HttpPost("parents"), Authorize(Roles = AppRoles.Admin)]
    public async Task<ActionResult<ParentProfileDto>> CreateParent(CreateParentRequest request, CancellationToken ct)
    {
        var parent = await identity.CreateParentAsync(request, ct);
        return Created($"/api/identity/parents/{parent.Id}", parent);
    }

    [HttpPost("student-parents"), Authorize(Roles = AppRoles.Admin + "," + AppRoles.Teacher)]
    public Task<StudentParentDto> LinkParent(LinkParentRequest request, CancellationToken ct)
        => identity.LinkParentAsync(request, ct);

    [HttpPost("staff"), Authorize(Roles = AppRoles.Admin)]
    public async Task<ActionResult<StaffProfileDto>> CreateStaff(CreateStaffRequest request, CancellationToken ct)
    {
        var staff = await identity.CreateStaffAsync(request, ct);
        return Created($"/api/identity/staff/{staff.Id}", staff);
    }
}
