using System.ComponentModel.DataAnnotations;

namespace LearnSpace.Api.Modules.Identity;

public record CreateIdentityUserRequest(
    [param: Required, EmailAddress, StringLength(256)] string Email,
    [param: Required, StringLength(100)] string DisplayName,
    [param: Required, MinLength(8), StringLength(100)] string Password,
    [param: Required, StringLength(30)] string Role,
    [param: Phone, StringLength(30)] string? Phone = null);

public record CreateStudentRequest(Guid UserId, [param: StringLength(50)] string? Code = null);
public record CreateParentRequest(Guid UserId);
public record LinkParentRequest(Guid StudentId, Guid ParentId, [param: Required, StringLength(80)] string Relation, bool IsPrimary);
public record CreateStaffRequest(Guid UserId, Guid TeacherId, [param: Required, StringLength(100)] string JobTitle);

public record StudentProfileDto(Guid Id, Guid UserId, string DisplayName, string Email, string Code);
public record ParentProfileDto(Guid Id, Guid UserId);
public record StudentParentDto(Guid StudentId, Guid ParentId, string Relation, bool IsPrimary);
public record StaffProfileDto(Guid Id, Guid UserId, Guid TeacherId, string JobTitle);
