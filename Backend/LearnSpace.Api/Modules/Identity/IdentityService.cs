using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Catalog;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Identity;

public interface IStudentDirectory
{
    Task<bool> StudentExistsAsync(Guid studentId, CancellationToken ct = default);
    Task<Guid?> GetStudentIdForUserAsync(Guid userId, CancellationToken ct = default);
    Task<List<Guid>> GetStudentIdsForParentUserAsync(Guid userId, CancellationToken ct = default);
}

public interface IStaffDirectory
{
    Task<Guid?> GetTeacherIdForStaffUserAsync(Guid staffUserId, CancellationToken ct = default);
}

public class IdentityService(AppDbContext db, UserManager<ApplicationUser> users) : IStudentDirectory, IStaffDirectory
{
    public async Task<UserDto> RegisterAsync(RegisterRequest request, CancellationToken ct = default)
    {
        var role = NormalizeRole(request.Role, publicOnly: true);
        var user = await CreateUserCoreAsync(request.Email, request.DisplayName, request.Password, role, request.Phone, ct);
        return await ToUserDtoAsync(user, role, ct);
    }

    public async Task<UserDto> CreateUserAsync(CreateIdentityUserRequest request, CancellationToken ct = default)
    {
        var role = NormalizeRole(request.Role, publicOnly: false);
        var user = await CreateUserCoreAsync(request.Email, request.DisplayName, request.Password, role, request.Phone, ct);
        return await ToUserDtoAsync(user, role, ct);
    }

    public async Task<UserDto> GetUserDtoAsync(ApplicationUser user, CancellationToken ct = default)
    {
        var role = (await users.GetRolesAsync(user)).FirstOrDefault() ?? "";
        return await ToUserDtoAsync(user, role, ct);
    }

    public async Task<List<UserDto>> ListUsersAsync(CancellationToken ct = default)
    {
        var all = await db.Users.AsNoTracking().OrderBy(x => x.DisplayName).ToListAsync(ct);
        var result = new List<UserDto>();
        foreach (var user in all) result.Add(await GetUserDtoAsync(user, ct));
        return result;
    }

    public async Task<List<StudentProfileDto>> GetStudentsAsync(IReadOnlyCollection<Guid>? studentProfileIds, CancellationToken ct = default)
    {
        var query = from s in db.Students.AsNoTracking()
                    join u in db.Users.AsNoTracking() on s.UserId equals u.Id
                    where !s.IsDeleted
                    orderby u.DisplayName
                    select new StudentProfileDto(s.Id, s.UserId, u.DisplayName, u.Email ?? "", s.Code);
        if (studentProfileIds is not null)
            query = query.Where(x => studentProfileIds.Contains(x.Id));
        return await query.ToListAsync(ct);
    }

    public async Task<StudentProfileDto> CreateStudentAsync(CreateStudentRequest request, CancellationToken ct = default)
    {
        var user = await RequireUserInRoleAsync(request.UserId, AppRoles.Student, ct);
        if (await db.Students.IgnoreQueryFilters().AnyAsync(x => x.UserId == user.Id, ct))
            throw AppException.Conflict("A student profile already exists for this user.");
        var code = Input.OptionalNullable(request.Code, 50)?.ToUpperInvariant() ?? NewStudentCode();
        if (await db.Students.IgnoreQueryFilters().AnyAsync(x => x.Code == code, ct))
            throw AppException.Conflict("Student code already exists.");
        var student = new Student { UserId = user.Id, Code = code };
        db.Students.Add(student);
        await db.SaveChangesAsync(ct);
        return new StudentProfileDto(student.Id, user.Id, user.DisplayName, user.Email ?? "", student.Code);
    }

    public async Task DeleteStudentAsync(Guid studentProfileId, CancellationToken ct = default)
    {
        var student = await db.Students.IgnoreQueryFilters().SingleOrDefaultAsync(x => x.Id == studentProfileId, ct)
            ?? throw AppException.NotFound("Student not found.");
        student.IsDeleted = true;
        await db.SaveChangesAsync(ct);
    }

    public async Task<ParentProfileDto> CreateParentAsync(CreateParentRequest request, CancellationToken ct = default)
    {
        var user = await RequireUserInRoleAsync(request.UserId, AppRoles.Parent, ct);
        if (await db.Parents.AnyAsync(x => x.UserId == user.Id, ct))
            throw AppException.Conflict("A parent profile already exists for this user.");
        var parent = new Parent { UserId = user.Id };
        db.Parents.Add(parent);
        await db.SaveChangesAsync(ct);
        return new ParentProfileDto(parent.Id, parent.UserId);
    }

    public async Task<StudentParentDto> LinkParentAsync(LinkParentRequest request, CancellationToken ct = default)
    {
        if (!await db.Students.AnyAsync(x => x.Id == request.StudentId, ct))
            throw AppException.NotFound("Student not found.");
        if (!await db.Parents.AnyAsync(x => x.Id == request.ParentId, ct))
            throw AppException.NotFound("Parent not found.");
        if (await db.StudentParents.AnyAsync(x => x.StudentId == request.StudentId && x.ParentId == request.ParentId, ct))
            throw AppException.Conflict("This parent is already linked to the student.");
        var link = new StudentParent
        {
            StudentId = request.StudentId,
            ParentId = request.ParentId,
            Relation = Input.Required(request.Relation, "Relation", 80),
            IsPrimary = request.IsPrimary
        };
        db.StudentParents.Add(link);
        await db.SaveChangesAsync(ct);
        return new StudentParentDto(link.StudentId, link.ParentId, link.Relation, link.IsPrimary);
    }

    public async Task<StaffProfileDto> CreateStaffAsync(CreateStaffRequest request, CancellationToken ct = default)
    {
        var user = await RequireUserInRoleAsync(request.UserId, AppRoles.Staff, ct);
        if (!await db.TeacherProfiles.AnyAsync(x => x.UserId == request.TeacherId, ct))
            throw AppException.NotFound("Teacher not found.");
        if (await db.Staff.AnyAsync(x => x.UserId == user.Id, ct))
            throw AppException.Conflict("A staff profile already exists for this user.");
        var staff = new Staff
        {
            UserId = user.Id,
            TeacherId = request.TeacherId,
            JobTitle = Input.Required(request.JobTitle, "Job title", 100)
        };
        db.Staff.Add(staff);
        await db.SaveChangesAsync(ct);
        return new StaffProfileDto(staff.Id, staff.UserId, staff.TeacherId, staff.JobTitle);
    }

    public Task<bool> StudentExistsAsync(Guid studentId, CancellationToken ct = default)
        => db.Students.AsNoTracking().AnyAsync(x => x.Id == studentId, ct);

    public Task<Guid?> GetStudentIdForUserAsync(Guid userId, CancellationToken ct = default)
        => db.Students.Where(x => x.UserId == userId).Select(x => (Guid?)x.Id).SingleOrDefaultAsync(ct);

    public Task<List<Guid>> GetStudentIdsForParentUserAsync(Guid userId, CancellationToken ct = default)
        => (from parent in db.Parents.AsNoTracking()
            join link in db.StudentParents.AsNoTracking() on parent.Id equals link.ParentId
            where parent.UserId == userId
            select link.StudentId).Distinct().ToListAsync(ct);

    public Task<Guid?> GetTeacherIdForStaffUserAsync(Guid staffUserId, CancellationToken ct = default)
        => db.Staff.Where(x => x.UserId == staffUserId).Select(x => (Guid?)x.TeacherId).SingleOrDefaultAsync(ct);

    private async Task<ApplicationUser> CreateUserCoreAsync(
        string emailInput, string displayNameInput, string password, string role, string? phoneInput, CancellationToken ct)
    {
        var email = Input.Required(emailInput, "Email", 256).ToLowerInvariant();
        var displayName = Input.Required(displayNameInput, "Display name", 100);
        var phone = Input.OptionalNullable(phoneInput, 30);
        if (phone is not null && await db.Users.AnyAsync(x => x.PhoneNumber == phone, ct))
            throw AppException.Conflict("Phone number is already in use.");

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            DisplayName = displayName,
            PhoneNumber = phone,
            EmailConfirmed = true,
            IsActive = true
        };
        var created = await users.CreateAsync(user, password);
        if (!created.Succeeded)
            throw AppException.BadRequest(string.Join(" ", created.Errors.Select(e => e.Description)));
        var assigned = await users.AddToRoleAsync(user, role);
        if (!assigned.Succeeded)
            throw AppException.BadRequest(string.Join(" ", assigned.Errors.Select(e => e.Description)));

        if (role == AppRoles.Teacher)
            db.TeacherProfiles.Add(new TeacherProfile { UserId = user.Id });
        else if (role == AppRoles.Student)
            db.Students.Add(new Student { UserId = user.Id, Code = NewStudentCode() });
        else if (role == AppRoles.Parent)
            db.Parents.Add(new Parent { UserId = user.Id });

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return user;
    }

    private async Task<UserDto> ToUserDtoAsync(ApplicationUser user, string role, CancellationToken ct)
    {
        string? studentCode = null;
        var teacherProfileComplete = false;
        if (role == AppRoles.Student)
            studentCode = await db.Students.Where(x => x.UserId == user.Id).Select(x => x.Code).SingleOrDefaultAsync(ct);
        if (role == AppRoles.Teacher)
        {
            var profile = await db.TeacherProfiles.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == user.Id, ct);
            teacherProfileComplete = profile?.TeachingType is not null
                && await db.TeacherSubjects.AnyAsync(x => x.TeacherId == user.Id, ct)
                && await db.TeacherLevels.AnyAsync(x => x.TeacherId == user.Id, ct);
        }
        return new UserDto(user.Id, user.Email ?? "", user.DisplayName, role, studentCode, teacherProfileComplete);
    }

    private async Task<ApplicationUser> RequireUserInRoleAsync(Guid userId, string role, CancellationToken ct)
    {
        Input.RequiredId(userId, "User");
        var user = await users.FindByIdAsync(userId.ToString())
            ?? throw AppException.NotFound("User not found.");
        if (!await users.IsInRoleAsync(user, role))
            throw AppException.BadRequest($"The user must have the {role} role.");
        return user;
    }

    private static string NormalizeRole(string? roleInput, bool publicOnly)
    {
        var allowed = publicOnly ? new[] { AppRoles.Student, AppRoles.Teacher } : AppRoles.All;
        return allowed.FirstOrDefault(x => string.Equals(x, roleInput?.Trim(), StringComparison.OrdinalIgnoreCase))
            ?? throw AppException.BadRequest(publicOnly
                ? "Public registration is available for Student and Teacher accounts only."
                : "Role must be Admin, Teacher, Student, Parent, or Staff.");
    }

    private static string NewStudentCode() => "STU-" + Guid.NewGuid().ToString("N")[..8].ToUpperInvariant();
}
