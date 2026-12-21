using System.ComponentModel.DataAnnotations;

namespace LearnSpace.Api.Modules.Identity;

public record RegisterRequest(
    [param: Required, EmailAddress, StringLength(256)] string Email,
    [param: Required, MinLength(8), StringLength(100)] string Password,
    [param: Required, StringLength(100)] string DisplayName,
    [param: Required, StringLength(30)] string Role,
    [param: Phone, StringLength(30)] string? Phone = null);

public record LoginRequest(
    [param: Required, EmailAddress, StringLength(256)] string Email,
    [param: Required, StringLength(100)] string Password);

public record UserDto(
    Guid Id,
    string Email,
    string DisplayName,
    string Role,
    string? StudentCode,
    bool TeacherProfileComplete);

public record LoginResponse(string AccessToken, DateTime ExpiresAt, UserDto User);
