using System.Text;
using System.Text.Json.Serialization;
using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Common.Storage;
using LearnSpace.Api.Data;
using LearnSpace.Api.Data.Seed;
using LearnSpace.Api.Modules.Catalog;
using LearnSpace.Api.Modules.Enrollments;
using LearnSpace.Api.Modules.Identity;
using LearnSpace.Api.Modules.Groups;
using LearnSpace.Api.Modules.Content;
using LearnSpace.Api.Modules.Assessments;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

// ---------------------------------------------------------------------
// Request size: big enough for the largest upload (the teacher logo) plus form overhead.
// ---------------------------------------------------------------------
var largestUploadMb = config.GetSection("Storage:Uploads").GetChildren()
    .Select(c => c.GetValue<int?>("MaxMb") ?? 0)
    .DefaultIfEmpty(20)
    .Max();
var maxRequestBytes = (largestUploadMb + 10) * 1024L * 1024L;

builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = maxRequestBytes);
builder.Services.Configure<FormOptions>(o => o.MultipartBodyLengthLimit = maxRequestBytes);

// ---------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------
builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseNpgsql(config.GetConnectionString("Default"), npg => npg.UseVector()));

// ---------------------------------------------------------------------
// Identity + JWT
// ---------------------------------------------------------------------
builder.Services
    .AddIdentityCore<ApplicationUser>(o =>
    {
        o.User.RequireUniqueEmail = true;
        o.Password.RequiredLength = 8;
    })
    .AddRoles<IdentityRole<Guid>>()
    .AddEntityFrameworkStores<AppDbContext>();

var jwtKey = config["Jwt:Key"] ?? throw new InvalidOperationException("Jwt:Key is not configured.");

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.MapInboundClaims = false;   // keep the short claim names "sub" and "role"
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = config["Jwt:Issuer"],
            ValidateAudience = true,
            ValidAudience = config["Jwt:Audience"],
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = "sub",
            RoleClaimType = "role"
        };
    });
builder.Services.AddAuthorization();

// ---------------------------------------------------------------------
// MVC, errors, Swagger, CORS
// ---------------------------------------------------------------------
builder.Services
    .AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

builder.Services.AddProblemDetails();

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "LearnSpace API", Version = "v1" });

    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Paste the accessToken returned by POST /api/auth/login (no 'Bearer ' prefix)."
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
            },
            Array.Empty<string>()
        }
    });
});

var allowedOrigins = config.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? [config["Cors:AllowedOrigin"] ?? "http://localhost:5173"];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(allowedOrigins)
    .AllowAnyHeader()
    .AllowAnyMethod()
    .WithExposedHeaders("Content-Range", "Accept-Ranges", "Content-Length")));

// ---------------------------------------------------------------------
// Module services (concrete classes; interfaces only where another module needs them)
// ---------------------------------------------------------------------
builder.Services.AddSingleton<IStorageService, LocalDiskStorage>();
builder.Services.AddSingleton<UploadValidator>();

// Identity
builder.Services.AddScoped<TokenService>();
builder.Services.AddScoped<IUserLookup, UserLookup>();
builder.Services.AddScoped<IdentityService>();
builder.Services.AddScoped<IStudentDirectory>(sp => sp.GetRequiredService<IdentityService>());
builder.Services.AddScoped<IStaffDirectory>(sp => sp.GetRequiredService<IdentityService>());

// Catalog and course cohorts
builder.Services.AddScoped<CourseService>();
builder.Services.AddScoped<TeacherService>();
builder.Services.AddScoped<SubjectService>();
builder.Services.AddScoped<GroupService>();

// Enrollment is the single access-control point for course content.
builder.Services.AddScoped<EnrollmentService>();

// Course content and manual assessments
builder.Services.AddScoped<ContentService>();
builder.Services.AddScoped<TranscriptionService>();
builder.Services.AddSingleton<VideoUrlSigner>();
builder.Services.AddHttpClient("ai-transcription");
builder.Services.AddHostedService<TranscriptionWorker>();
builder.Services.AddScoped<AiClient>();
builder.Services.AddScoped<RagService>();
builder.Services.AddHostedService<IndexingWorker>();
builder.Services.AddScoped<QuizService>();
builder.Services.AddScoped<AssignmentService>();
builder.Services.AddScoped<LearningService>();
builder.Services.AddScoped<TeacherWorkspaceService>();
builder.Services.AddScoped<InboxService>();
builder.Services.AddScoped<ChatService>();
builder.Services.AddScoped<PasswordConfirmationService>();

builder.Services.AddScoped<DbSeeder>();

var app = builder.Build();

// ---------------------------------------------------------------------
// Development startup: migrate, create roles, seed
// ---------------------------------------------------------------------
if (app.Environment.IsDevelopment())
{
    // In Docker the database container can report healthy before its DNS name
    // resolves reliably from the API container, so retry transient connection
    // failures instead of crash-looping on the first attempt.
    for (var attempt = 1; ; attempt++)
    {
        try
        {
            using var scope = app.Services.CreateScope();
            var services = scope.ServiceProvider;
            var db = services.GetRequiredService<AppDbContext>();

            if (db.Database.GetMigrations().Any())
                await db.Database.MigrateAsync();
            else
                await db.Database.EnsureCreatedAsync();

            var roleManager = services.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
            foreach (var role in AppRoles.All)
            {
                if (!await roleManager.RoleExistsAsync(role))
                    await roleManager.CreateAsync(new IdentityRole<Guid>(role));
            }

            await services.GetRequiredService<DbSeeder>().SeedAsync();
            break;
        }
        catch (Exception ex) when (attempt < 15 && ex is Npgsql.NpgsqlException or System.Net.Sockets.SocketException)
        {
            app.Logger.LogWarning(
                "Database not reachable yet (attempt {Attempt}/15): {Message}. Retrying in 2s...",
                attempt, ex.Message);
            Npgsql.NpgsqlConnection.ClearAllPools();
            await Task.Delay(TimeSpan.FromSeconds(2));
        }
    }
}

// ---------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------
app.UseCors();                                   // before the error middleware so error responses keep their CORS headers
app.UseMiddleware<ExceptionHandlingMiddleware>();
app.UseStatusCodePages();                        // ProblemDetails bodies for bare 401 / 403 / 404

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
    app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();
}

app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

app.Run();
