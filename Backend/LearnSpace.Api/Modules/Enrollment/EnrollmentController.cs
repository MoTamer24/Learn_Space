using LearnSpace.Api.Common;
using LearnSpace.Api.Modules.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LearnSpace.Api.Modules.Enrollments;

[ApiController, Route("api")]
public class EnrollmentController(EnrollmentService enrollments) : ControllerBase
{
    [HttpPost("courses/{courseId:guid}/enroll"), Authorize(Roles = AppRoles.Student)]
    public async Task<ActionResult<EnrollmentDto>> Enroll(Guid courseId, EnrollRequest request, CancellationToken ct)
    {
        var (enrollment, created) = await enrollments.EnrollAsync(User.GetUserId(), courseId, request, ct);
        return created ? StatusCode(201, enrollment) : Ok(enrollment);
    }

    [HttpGet("enrollments/me"), Authorize(Roles = AppRoles.Student)]
    public Task<List<MyEnrollmentDto>> Mine(CancellationToken ct)
        => enrollments.GetMineAsync(User.GetUserId(), ct);

    [HttpGet("courses/{courseId:guid}/students"), Authorize(Roles = AppRoles.Teacher)]
    public Task<List<CourseStudentDto>> Students(Guid courseId, CancellationToken ct)
        => enrollments.GetCourseStudentsAsync(User.GetUserId(), courseId, ct);
}
