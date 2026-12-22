using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Modules.Identity;
using Microsoft.AspNetCore.Identity;

namespace LearnSpace.Api.Common;

/// <summary>
/// Destructive teacher actions require re-entering the account password,
/// sent in the X-Confirm-Password header and verified server-side.
/// </summary>
public class PasswordConfirmationService(UserManager<ApplicationUser> users)
{
    public const string HeaderName = "X-Confirm-Password";

    public async Task RequireAsync(HttpRequest request, Guid userId)
    {
        var password = request.Headers[HeaderName].ToString();
        if (string.IsNullOrEmpty(password))
            throw AppException.Forbidden("Enter your password to confirm this deletion.");
        var user = await users.FindByIdAsync(userId.ToString())
            ?? throw AppException.Forbidden("Enter your password to confirm this deletion.");
        if (!await users.CheckPasswordAsync(user, password))
            throw AppException.Forbidden("That password is not correct. Nothing was deleted.");
    }
}
