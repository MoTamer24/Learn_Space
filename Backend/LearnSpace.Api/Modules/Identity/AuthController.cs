using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace LearnSpace.Api.Modules.Identity;

[ApiController]
[Route("api/auth")]
public class AuthController(
    UserManager<ApplicationUser> users,
    IdentityService identity,
    TokenService tokens) : ControllerBase
{
    [HttpPost("register")]
    public async Task<ActionResult<UserDto>> Register(RegisterRequest request, CancellationToken ct)
    {
        var user = await identity.RegisterAsync(request, ct);
        return Created("/api/auth/login", user);
    }

    [HttpPost("login")]
    public async Task<ActionResult<LoginResponse>> Login(LoginRequest request, CancellationToken ct)
    {
        var email = Input.Required(request.Email, "Email", 256).ToLowerInvariant();
        var user = await users.FindByEmailAsync(email);
        if (user is null || !user.IsActive || !await users.CheckPasswordAsync(user, request.Password))
            throw AppException.Unauthorized("Invalid email or password.");
        var dto = await identity.GetUserDtoAsync(user, ct);
        var (token, expiresAt) = tokens.Create(user, dto.Role);
        return new LoginResponse(token, expiresAt, dto);
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<UserDto>> Me(CancellationToken ct)
    {
        var user = await users.FindByIdAsync(User.GetUserId().ToString())
            ?? throw AppException.Unauthorized();
        return await identity.GetUserDtoAsync(user, ct);
    }
}
