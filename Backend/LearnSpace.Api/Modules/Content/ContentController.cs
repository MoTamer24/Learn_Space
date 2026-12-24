using LearnSpace.Api.Common;
using LearnSpace.Api.Modules.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LearnSpace.Api.Modules.Content;

[ApiController, Route("api/courses/{courseId:guid}"), Authorize]
public class ContentController(ContentService content, TranscriptionService transcription, PasswordConfirmationService passwordConfirmation) : ControllerBase
{
    [HttpGet("topics")]
    public Task<List<TopicDto>> Topics(Guid courseId, CancellationToken ct)
        => content.ListTopicsAsync(User.GetUserId(), courseId, ct);

    [HttpPost("topics"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<ActionResult<TopicDto>> CreateTopic(Guid courseId, TopicRequest request, CancellationToken ct)
    {
        var topic = await content.CreateTopicAsync(User.GetUserId(), courseId, request, ct);
        return Created($"/api/courses/{courseId}/topics/{topic.Id}", topic);
    }

    [HttpPut("topics/{topicId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public Task<TopicDto> UpdateTopic(Guid courseId, Guid topicId, TopicRequest request, CancellationToken ct)
        => content.UpdateTopicAsync(User.GetUserId(), courseId, topicId, request, ct);

    [HttpDelete("topics/{topicId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<IActionResult> DeleteTopic(Guid courseId, Guid topicId, CancellationToken ct)
    {
        await passwordConfirmation.RequireAsync(Request, User.GetUserId());
        await content.DeleteTopicAsync(User.GetUserId(), courseId, topicId, ct);
        return NoContent();
    }

    [HttpGet("lectures")]
    public Task<List<LectureDto>> Lectures(Guid courseId, CancellationToken ct)
        => content.ListLecturesAsync(User.GetUserId(), courseId, ct);

    [HttpPost("lectures"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<ActionResult<LectureDto>> CreateLecture(Guid courseId, LectureRequest request, CancellationToken ct)
    {
        var lecture = await content.CreateLectureAsync(User.GetUserId(), courseId, request, ct);
        return Created($"/api/courses/{courseId}/lectures/{lecture.Id}", lecture);
    }

    [HttpPut("lectures/{lectureId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public Task<LectureDto> UpdateLecture(Guid courseId, Guid lectureId, LectureRequest request, CancellationToken ct)
        => content.UpdateLectureAsync(User.GetUserId(), courseId, lectureId, request, ct);

    [HttpDelete("lectures/{lectureId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<IActionResult> DeleteLecture(Guid courseId, Guid lectureId, CancellationToken ct)
    {
        await passwordConfirmation.RequireAsync(Request, User.GetUserId());
        await content.DeleteLectureAsync(User.GetUserId(), courseId, lectureId, ct);
        return NoContent();
    }

    [HttpPost("lectures/{lectureId:guid}/video"), Authorize(Roles = AppRoles.Teacher), Consumes("multipart/form-data")]
    [RequestSizeLimit(1024L * 1024 * 1024)]
    public async Task<ActionResult<LectureDto>> UploadVideo(Guid courseId, Guid lectureId, IFormFile file, CancellationToken ct)
    {
        // 202: video stored, transcription runs in the background.
        var lecture = await content.UploadVideoAsync(User.GetUserId(), courseId, lectureId, file, ct);
        return Accepted($"/api/courses/{courseId}/lectures/{lectureId}/transcription", lecture);
    }

    [HttpGet("lectures/{lectureId:guid}/transcription")]
    public Task<TranscriptionStatusDto> TranscriptionStatus(Guid courseId, Guid lectureId, CancellationToken ct)
        => transcription.StatusAsync(User.GetUserId(), courseId, lectureId, ct);

    [HttpGet("lectures/{lectureId:guid}/transcript")]
    public Task<TranscriptDto> Transcript(Guid courseId, Guid lectureId, CancellationToken ct)
        => transcription.TranscriptAsync(User.GetUserId(), courseId, lectureId, ct);

    [HttpPost("lectures/{lectureId:guid}/transcription/retry"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<ActionResult<TranscriptionStatusDto>> RetryTranscription(Guid courseId, Guid lectureId, CancellationToken ct)
        => Accepted(await transcription.RetryAsync(User.GetUserId(), courseId, lectureId, ct));

    [HttpGet("lectures/{lectureId:guid}/video-url")]
    public Task<SignedVideoUrlDto> VideoUrl(Guid courseId, Guid lectureId, CancellationToken ct)
        => transcription.SignedVideoUrlAsync(User.GetUserId(), courseId, lectureId, ct);

    [HttpGet("lectures/{lectureId:guid}/video-signed"), AllowAnonymous]
    public async Task<IActionResult> SignedVideo(Guid courseId, Guid lectureId, long exp, string? sig, CancellationToken ct)
    {
        var (stream, contentType) = await transcription.OpenSignedVideoAsync(courseId, lectureId, exp, sig, ct);
        return File(stream, contentType, enableRangeProcessing: true);
    }

    [HttpGet("lectures/{lectureId:guid}/video")]
    public async Task<IActionResult> Video(Guid courseId, Guid lectureId, CancellationToken ct)
    {
        var (stream, contentType, _) = await content.OpenVideoAsync(User.GetUserId(), courseId, lectureId, ct);
        return File(stream, contentType, enableRangeProcessing: true);
    }

    [HttpPost("lectures/{lectureId:guid}/resources/link"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<ActionResult<LectureResourceDto>> AddLink(
        Guid courseId, Guid lectureId, ResourceLinkRequest request, CancellationToken ct)
    {
        var resource = await content.AddLinkResourceAsync(User.GetUserId(), courseId, lectureId, request, ct);
        return Created($"/api/courses/{courseId}/lectures/{lectureId}/resources/{resource.Id}", resource);
    }

    [HttpPost("lectures/{lectureId:guid}/resources/file"), Authorize(Roles = AppRoles.Teacher), Consumes("multipart/form-data")]
    public async Task<ActionResult<LectureResourceDto>> AddFile(
        Guid courseId, Guid lectureId, [FromForm] string? title, [FromForm] int sortOrder, IFormFile file, CancellationToken ct)
    {
        var resource = await content.AddFileResourceAsync(User.GetUserId(), courseId, lectureId, title, sortOrder, file, ct);
        return Created($"/api/courses/{courseId}/lectures/{lectureId}/resources/{resource.Id}", resource);
    }

    [HttpGet("lectures/{lectureId:guid}/resources/{resourceId:guid}/download")]
    public async Task<IActionResult> DownloadResource(Guid courseId, Guid lectureId, Guid resourceId, CancellationToken ct)
    {
        var (stream, contentType, fileName) = await content.OpenResourceAsync(
            User.GetUserId(), courseId, lectureId, resourceId, ct);
        return File(stream, contentType, fileName);
    }

    [HttpDelete("lectures/{lectureId:guid}/resources/{resourceId:guid}"), Authorize(Roles = AppRoles.Teacher)]
    public async Task<IActionResult> DeleteResource(Guid courseId, Guid lectureId, Guid resourceId, CancellationToken ct)
    {
        await passwordConfirmation.RequireAsync(Request, User.GetUserId());
        await content.DeleteResourceAsync(User.GetUserId(), courseId, lectureId, resourceId, ct);
        return NoContent();
    }

    [HttpPut("lectures/{lectureId:guid}/progress"), Authorize(Roles = AppRoles.Student)]
    public Task<LectureProgressDto> Progress(
        Guid courseId, Guid lectureId, LectureProgressRequest request, CancellationToken ct)
        => content.UpdateProgressAsync(User.GetUserId(), courseId, lectureId, request, ct);
}
