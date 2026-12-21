using LearnSpace.Api.Modules.Catalog;

namespace LearnSpace.Api.Modules.Enrollments;

public record EnrollRequest(Guid? GroupId = null);

public record EnrollmentDto(
    Guid Id,
    Guid CourseId,
    Guid GroupId,
    Guid StudentUserId,
    EnrollmentStatus Status,
    DateTime EnrolledAt);

public record MyEnrollmentDto(
    Guid EnrollmentId,
    DateTime EnrolledAt,
    GroupDto Group,
    CourseDto Course);

public record CourseStudentDto(
    Guid StudentUserId,
    string DisplayName,
    string Email,
    Guid GroupId,
    string GroupName,
    DateTime EnrolledAt,
    int ProgressPercent);
