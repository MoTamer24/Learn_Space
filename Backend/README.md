# LearnSpace Backend

ASP.NET Core 10 Web API for LearnSpace.

- .NET 10, controllers, modular monolith (one project, one folder per module)
- EF Core + PostgreSQL (Npgsql)
- ASP.NET Core Identity + JWT bearer auth
- Local-disk file storage behind `IStorageService`
- No MediatR/CQRS/repository/AutoMapper layers

## Run

```bash
docker compose up -d        # PostgreSQL on localhost:5433
cd LearnSpace.Api
dotnet run                  # http://localhost:5080, Swagger at /swagger
```

In Development, startup applies EF Core migrations, creates the five roles
(Admin, Teacher, Student, Parent, Staff), and seeds demo data if the database
has no users. Uploaded files go to `LearnSpace.Api/storage/`.

Demo accounts all use `Dev@12345`: `admin@learnspace.dev`,
`teacher@learnspace.dev`, `sara.teacher@learnspace.dev`,
`student@learnspace.dev`, `student2@learnspace.dev`,
`parent@learnspace.dev`, `assistant@learnspace.dev`.

> Before real use, replace `Jwt:Key` in `LearnSpace.Api/appsettings.json`
> with a long random secret. The committed value is a development placeholder.

## Model decisions

- **Course = content** (lectures, resources, topics, quizzes, assignments).
- **Group = cohort/section inside a course** (schedule + capacity). Creating a
  course also creates a default Main group, so student enrollment stays one
  click; students may choose another group when several exist.
- **One enrollment record** links student user + course + group. There is no
  separate group-enrollment table.
- IDs are explicit about what they reference: `StudentUserId` is an
  `ApplicationUser` id; student profile ids are only used for Parent linking.
- Course subject/level are catalog references, not free-text strings.
- Manual quiz questions carry topic, source (`Manual` now, `Ai` later), and
  status, and attempts snapshot question text/points so later edits cannot
  change old attempts. Quizzes cannot be edited/deleted after attempts exist.
- Lecture videos are real private uploads. The API checks teacher ownership or
  active enrollment before serving a video/resource/submission file. Advanced
  video security/privacy is deferred; see `../docs/later-list.md`.

## Input style

Every module follows the same input style:

- Request DTO records with validation attributes on constructor parameters.
- Thin controllers: routing, role attributes, status codes only.
- Services normalize/validate input through `Common/Input.cs` and throw
  `AppException` for expected failures.
- Responses are DTOs, never EF entities.
- Errors are `ProblemDetails`: 400 invalid input, 401 not signed in,
  403 not allowed, 404 not found, 409 rule violation.

## Endpoints

See [`../docs/learnspace-base-contract.md`](../docs/learnspace-base-contract.md)
for the full contract. Main areas:

| Area | Routes |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Catalog | `GET /api/catalog/subjects`, `GET /api/catalog/levels`, `GET /api/catalog/subject-levels` |
| Teachers | `GET /api/teachers`, `GET /api/teachers/{id}`, `PUT /api/teachers/me/profile`, logo/banner upload, `GET /api/teachers/me/courses` |
| Courses/groups | `GET/POST /api/courses`, `PUT /api/courses/{id}`, publish/unpublish, cover upload, `GET/POST /api/courses/{id}/groups`, group update, group sessions |
| Enrollment | `POST /api/courses/{id}/enroll`, `GET /api/enrollments/me`, `GET /api/courses/{id}/students` |
| Content | topics, lectures, lecture video upload/playback, link/file resources, lecture progress under `/api/courses/{id}/...` |
| Quizzes | course quiz list/create, quiz detail/update/delete, attempts, submit, teacher grading |
| Assignments | course assignment list/create, update/delete, submission upload/download, grading |
| Learning | `GET /api/learning/todo`, `GET /api/learning/grades`, student/teacher dashboards |
| Identity | Admin-managed users/students/parents/staff under `/api/identity/...` |

Public registration creates Student or Teacher accounts only. Parent, Staff,
and Admin accounts are created by an Admin and have no base UI yet.

## Configuration

`LearnSpace.Api/appsettings.json`:

| Key | Meaning |
|---|---|
| `ConnectionStrings:Default` | PostgreSQL connection; matches `docker-compose.yml` (port 5433) |
| `Jwt:Key/Issuer/Audience` | JWT signing; access-token lifetime is 60 minutes |
| `Storage:RootPath` | upload storage folder, relative to the API project by default |
| `Storage:Uploads:*` | allowed extensions + max MB for `Image`, `Video` (1024 MB), `Document`, `Submission` |
| `Cors:AllowedOrigins` | frontend origins, default `http://localhost:5173` and `http://localhost:3000` |

## Migrations

The initial migration is in `LearnSpace.Api/Data/Migrations`. After changing
the model:

```bash
dotnet tool install --global dotnet-ef
cd LearnSpace.Api
dotnet ef migrations add <Name> --output-dir Data/Migrations
```

For non-Development environments, apply migrations and create roles yourself;
automatic seeding is Development-only.

## Structure

```text
LearnSpace.Api/
  Program.cs
  Common/                 Input normalization, errors, storage, current user
  Data/                   AppDbContext, migrations, seed
  Modules/
    Identity/             users, roles, student/parent/staff profiles
    Catalog/              teachers, subjects, levels, courses, topics
    Groups/               course cohorts, schedules, class sessions
    Enrollment/           single enrollment + course access checks
    Content/              lectures, resources, progress
    Assessments/          manual quizzes, assignments, grades/todo/dashboards
```
