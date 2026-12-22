# LearnSpace

LearnSpace is a learning platform where teachers publish courses and recorded lectures, students enroll in course groups, watch lectures, take manual quizzes, submit assignments, and track grades/progress. AI lecture features are planned later; see [`docs/later-list.md`](docs/later-list.md).

## Repository layout

```text
Backend/    ASP.NET Core 10 API + PostgreSQL
Frontend/   React + TypeScript + Vite web app
docs/       API contract and deferred-items list
```

## Run locally

Prerequisites: .NET SDK 10, Node.js 20+, Docker (for PostgreSQL), and `make`.

```bash
make setup   # first time only
make dev     # PostgreSQL + API (:5080) + frontend (:5173)
```

Other targets: `make backend`, `make frontend`, `make build`, `make db-up`, `make db-down`, `make db-reset`, `make help`.

Manual alternative:

```bash
# 1) PostgreSQL on localhost:5433
cd Backend
docker compose up -d

# 2) API on http://localhost:5080 (Swagger at /swagger)
cd LearnSpace.Api
dotnet run
```

In a second terminal:

```bash
cd Frontend
npm install
npm run dev
```

Open http://localhost:5173.

In Development, the API applies EF Core migrations, creates roles, and seeds demo data on a fresh database. Uploaded files are stored under `Backend/LearnSpace.Api/storage/` and are not committed.

## Demo accounts

All seeded accounts use password `Dev@12345`.

| Role | Email |
|---|---|
| Admin | `admin@learnspace.dev` |
| Teacher | `teacher@learnspace.dev` |
| Teacher | `sara.teacher@learnspace.dev` |
| Student | `student@learnspace.dev` |
| Student | `student2@learnspace.dev` |
| Parent | `parent@learnspace.dev` |
| Staff | `assistant@learnspace.dev` |

Parent, Staff, and Admin are intentionally dormant in the base UI. Staff may become a BOT/assistant later.

## Base scope

- Teacher/Student registration and sign-in; teacher setup with subjects, levels, teaching type, bio, logo/banner.
- Courses with subject/level, cover image, draft/published state.
- Groups are cohorts/sections inside a course: schedule + capacity live on the group, content lives on the course, and one enrollment record links student + course + group. A default Main group keeps enrollment one-click.
- Lectures with basic real video upload (up to 1 GB), external-link resources, uploaded file resources, and student progress.
- Manual MCQ-only quizzes (until AI features), one timed attempt, automatic grading, teacher analytics per quiz/question/student.
- Assignments with file submission, late handling, teacher grading/feedback.
- Student dashboard, To do, grades, computed progress; teacher dashboard, students, grading queue, weekly schedule.
- English UI for now; Arabic/RTL later.

API details: [`docs/learnspace-base-contract.md`](docs/learnspace-base-contract.md).
Backend details: [`Backend/README.md`](Backend/README.md).
Frontend details: [`Frontend/README.md`](Frontend/README.md).
