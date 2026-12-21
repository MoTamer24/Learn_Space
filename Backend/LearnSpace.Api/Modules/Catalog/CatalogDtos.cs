using System.ComponentModel.DataAnnotations;
using LearnSpace.Api.Modules.Groups;

namespace LearnSpace.Api.Modules.Catalog;

public record CatalogItemDto(Guid Id, string Name);

public record ScheduleRequest(
    DayOfWeek DayOfWeek,
    TimeOnly StartTime,
    TimeOnly EndTime);

public record ScheduleDto(Guid Id, DayOfWeek DayOfWeek, TimeOnly StartTime, TimeOnly EndTime);

public record GroupDto(
    Guid Id,
    Guid CourseId,
    string Name,
    int Capacity,
    bool IsDefault,
    GroupStatus Status,
    int EnrolledCount,
    List<ScheduleDto> Schedules);

public record GroupRequest(
    [param: Required, StringLength(160)] string Name,
    [param: Range(1, 100000)] int Capacity,
    bool IsDefault,
    List<ScheduleRequest>? Schedules = null);

public record CourseDto(
    Guid Id,
    Guid TeacherId,
    string TeacherName,
    string Title,
    string Description,
    CatalogItemDto Subject,
    CatalogItemDto? Level,
    CourseStatus Status,
    string? CoverUrl,
    DateOnly? StartDate,
    DateOnly? EndDate,
    List<GroupDto> Groups,
    int EnrollmentCount,
    int LectureCount,
    bool IsEnrolled,
    Guid? EnrolledGroupId,
    int ProgressPercent,
    DateTime CreatedAt,
    DateTime UpdatedAt);

public record CreateCourseRequest(
    [param: Required, StringLength(200)] string Title,
    [param: Required, StringLength(5000)] string Description,
    Guid SubjectId,
    Guid? LevelId,
    DateOnly? StartDate,
    DateOnly? EndDate,
    [param: StringLength(160)] string? GroupName = null,
    [param: Range(1, 100000)] int GroupCapacity = 100,
    List<ScheduleRequest>? Schedules = null);

public record UpdateCourseRequest(
    [param: Required, StringLength(200)] string Title,
    [param: Required, StringLength(5000)] string Description,
    Guid SubjectId,
    Guid? LevelId,
    DateOnly? StartDate,
    DateOnly? EndDate);

public record TeacherDto(
    Guid Id,
    string DisplayName,
    string Bio,
    TeachingType? TeachingType,
    string AccentColor,
    string? LogoUrl,
    string? BannerUrl,
    List<CatalogItemDto> Subjects,
    List<CatalogItemDto> Levels,
    int CourseCount,
    bool ProfileComplete);

public record TeacherDetailDto(TeacherDto Teacher, List<CourseDto> Courses);

public record UpdateTeacherProfileRequest(
    [param: Required, StringLength(100)] string DisplayName,
    [param: StringLength(2000)] string? Bio,
    TeachingType? TeachingType,
    [param: Required, RegularExpression("^#[0-9A-Fa-f]{6}$", ErrorMessage = "AccentColor must look like #0F766E.")] string AccentColor,
    List<Guid>? SubjectIds = null,
    List<Guid>? LevelIds = null);

public record CatalogNameRequest([param: Required, StringLength(120)] string Name);
public record SubjectLevelRequest(Guid SubjectId, Guid LevelId);
public record SubjectLevelDto(Guid Id, CatalogItemDto Subject, CatalogItemDto Level);
