using LearnSpace.Api.Common;
using LearnSpace.Api.Modules.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LearnSpace.Api.Modules.Catalog;

[ApiController, Route("api/teachers")]
public class TeachersController(TeacherService teachers, CourseService courses) : ControllerBase
{
    [HttpGet]
    public Task<List<TeacherDto>> List([FromQuery] string? search, [FromQuery] Guid? subjectId, CancellationToken ct)
        => teachers.ListAsync(search, subjectId, ct);

    [HttpGet("{id:guid}")]
    public Task<TeacherDetailDto> Get(Guid id, CancellationToken ct)
        => teachers.GetAsync(id, User.TryGetUserId(), ct);

    [HttpGet("{id:guid}/logo")]
    public async Task<IActionResult> Logo(Guid id, CancellationToken ct)
    {
        var (content, contentType) = await teachers.OpenImageAsync(id, banner: false, ct);
        return File(content, contentType);
    }

    [HttpGet("{id:guid}/banner")]
    public async Task<IActionResult> Banner(Guid id, CancellationToken ct)
    {
        var (content, contentType) = await teachers.OpenImageAsync(id, banner: true, ct);
        return File(content, contentType);
    }

    [HttpPut("me/profile"), Authorize(Roles = AppRoles.Teacher)]
    public Task<TeacherDto> UpdateProfile(UpdateTeacherProfileRequest request, CancellationToken ct)
        => teachers.UpdateProfileAsync(User.GetUserId(), request, ct);

    [HttpPost("me/logo"), Authorize(Roles = AppRoles.Teacher), Consumes("multipart/form-data")]
    public Task<TeacherDto> UploadLogo(IFormFile file, CancellationToken ct)
        => teachers.UploadLogoAsync(User.GetUserId(), file, ct);

    [HttpPost("me/banner"), Authorize(Roles = AppRoles.Teacher), Consumes("multipart/form-data")]
    public Task<TeacherDto> UploadBanner(IFormFile file, CancellationToken ct)
        => teachers.UploadBannerAsync(User.GetUserId(), file, ct);

    [HttpGet("me/courses"), Authorize(Roles = AppRoles.Teacher)]
    public Task<List<CourseDto>> MyCourses(CancellationToken ct)
        => courses.ListMineAsync(User.GetUserId(), ct);
}
