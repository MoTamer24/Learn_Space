# LearnSpace

LearnSpace is a learning platform where teachers publish courses and recorded lectures, students enroll in course groups, watch lectures, take manual quizzes, submit assignments, and track grades/progress. AI lecture features are planned later; see [`docs/later-list.md`](docs/later-list.md).

## Repository layout

```text
Backend/    ASP.NET Core 10 API + PostgreSQL
Frontend/   React + TypeScript + Vite web app
docs/       API contract and deferred-items list
AGENTS.md   Guide + decision log for developers and AI agents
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

## Architecture

LearnSpace is a modular monolith: one ASP.NET Core API, one PostgreSQL database, and one React frontend. Modules communicate through services inside the API; there are no microservices in the base.

```mermaid
flowchart LR
    subgraph Client["Browser"]
        FE["React + TypeScript + Vite<br/>Frontend/src"]
    end

    subgraph API["ASP.NET Core 10 API — modular monolith"]
        AUTH["Identity<br/>register · login · JWT · roles"]
        CAT["Catalog<br/>teachers · courses · subjects · levels"]
        GRP["Groups + Enrollment<br/>cohorts · schedules · access checks"]
        CON["Content<br/>topics · lectures · video · resources · progress"]
        ASM["Assessments<br/>MCQ quizzes · analytics · assignments · attachments"]
        INB["Inbox + Chat<br/>notifications · help notes · one chat per pair"]
        COM["Common<br/>input rules · ProblemDetails · uploads · password confirmation"]
    end

    DB[("PostgreSQL<br/>EF Core")]
    FS[("Local file storage<br/>videos · submissions · attachments")]

    FE -->|"HTTPS/JSON + JWT<br/>multipart for uploads"| API
    AUTH --> DB
    CAT --> DB
    GRP --> DB
    CON --> DB
    ASM --> DB
    INB --> DB
    CON --> FS
    ASM --> FS
    CAT --> FS
```

### Backend module map

Controllers stay thin: routing, authorization, and status codes only. Services own validation, ownership/access checks, and business rules. DTO records are the API contract; EF entities are never returned directly.

```mermaid
flowchart TD
    C["Controllers<br/>thin: route + authorize + status"] --> S["Services<br/>rules + access + transactions"]
    S --> E["EF Core entities<br/>Data/AppDbContext.cs"]
    S --> D["DTO records<br/>the public API contract"]
    S --> U["UploadValidator + IStorageService<br/>file kinds, size/type rules"]
    S --> P["PasswordConfirmationService<br/>teacher deletes need account password"]
    E --> PG[("PostgreSQL")]
    U --> ST[("storage/ on disk")]
    D --> FE["React frontend"]
```

| Module | Folder | Owns |
|---|---|---|
| Identity | `Modules/Identity` | Users, roles, JWT, student/parent/staff profiles |
| Catalog | `Modules/Catalog` | Subjects, levels, teacher profiles, courses, covers |
| Groups | `Modules/Groups` | Study groups (cohorts), weekly schedules, class sessions |
| Enrollment | `Modules/Enrollment` | Enrollment records and the central course-access check |
| Content | `Modules/Content` | Topics, lectures, video upload/playback, resources, progress |
| Assessments | `Modules/Assessments` | Quizzes, attempts, analytics, assignments, submissions, attachments, inbox, chat, dashboards/To do/grades |

### Domain model

The key decision: **content lives on the course, schedule/capacity live on the group, and one enrollment links student + course + group.**

```mermaid
classDiagram
    class ApplicationUser {
        Guid Id
        string Email
        string DisplayName
        role Student/Teacher/Admin/Parent/Staff
    }
    class TeacherProfile {
        string Bio
        TeachingType
        string AccentColor
        logo/banner keys
    }
    class Course {
        string Title
        SubjectId
        LevelId?
        Draft/Published
        cover key
    }
    class StudyGroup {
        string Name
        int Capacity
        bool IsDefault
    }
    class GroupSchedule {
        DayOfWeek
        TimeOnly Start/End
    }
    class Enrollment {
        CourseId
        GroupId
        StudentUserId
        Active
    }
    class CourseTopic {
        string Name
    }
    class Lecture {
        string Title
        int SortOrder
        video key/status
    }
    class LectureResource {
        File or Link
        string Title
    }
    class LectureProgress {
        bool IsCompleted
        int WatchSeconds
    }
    class Quiz {
        string Title
        Draft/Published
        DueAt?
        DurationMinutes
    }
    class QuizQuestion {
        MCQ only for now
        string Prompt
        decimal Points
        Source Manual/Ai
    }
    class QuizOption {
        string Text
        bool IsCorrect
    }
    class QuizAttempt {
        InProgress/Graded
        StartedAt/DeadlineAt/SubmittedAt
        decimal Score
    }
    class QuizAnswer {
        prompt/points snapshot
        selected option
        bool IsCorrect
    }
    class Assignment {
        string Title
        DueAt?
        decimal MaxPoints
    }
    class AssignmentAttachment {
        teacher file/image
    }
    class AssignmentSubmission {
        file metadata
        bool IsLate
        score/feedback
    }
    class TeacherInboxItem {
        QuizSubmitted/AssignmentSubmitted/HelpRequest
        bool IsRead
    }
    class Conversation {
        one per teacher-student pair
    }
    class ConversationMessage {
        string Body
        contextTitle/quiz/assignment hint
    }

    ApplicationUser "1" --> "0..1" TeacherProfile
    ApplicationUser "1" --> "*" Course : teaches
    Course "1" --> "*" StudyGroup
    StudyGroup "1" --> "*" GroupSchedule
    Course "1" --> "*" Enrollment
    StudyGroup "1" --> "*" Enrollment
    ApplicationUser "1" --> "*" Enrollment : student
    Course "1" --> "*" CourseTopic
    Course "1" --> "*" Lecture
    Lecture "1" --> "*" LectureResource
    Lecture "1" --> "*" LectureProgress
    Course "1" --> "*" Quiz
    Quiz "1" --> "*" QuizQuestion
    QuizQuestion "1" --> "*" QuizOption
    Quiz "1" --> "*" QuizAttempt
    QuizAttempt "1" --> "*" QuizAnswer
    Course "1" --> "*" Assignment
    Assignment "1" --> "*" AssignmentAttachment
    Assignment "1" --> "*" AssignmentSubmission
    ApplicationUser "1" --> "*" TeacherInboxItem : teacher receives
    ApplicationUser "1" --> "*" Conversation : teacher/student
    Conversation "1" --> "*" ConversationMessage
```

### Frontend map

```mermaid
flowchart TD
    APP["App.tsx<br/>routes + role guards"] --> AUTH["pages/Auth.tsx<br/>login · register · teacher setup/profile"]
    APP --> STU["pages/Student.tsx<br/>dashboard · explore · course subpages · lecture · quiz · assignment · todo · grades"]
    APP --> TEA["pages/Teacher.tsx<br/>dashboard · course manage tabs · lecture pages · assignment pages · quiz builder · students"]
    APP --> WORK["pages/TeacherWork.tsx<br/>quizzes + analytics · assignments · inbox notifications"]
    APP --> MSG["pages/Messages.tsx<br/>chat list · single chat with context chips"]
    STU --> COMP["components.tsx<br/>shell/nav · cards · KPI · week view · modals · delete-password modal"]
    TEA --> COMP
    WORK --> COMP
    MSG --> COMP
    COMP --> API["api.ts<br/>JWT fetch · ProblemDetails errors · blob download/preview"]
    API --> BE["ASP.NET Core API"]
```

Student course routes are subpages: `/courses/:id` overview, `/courses/:id/lectures`, `/courses/:id/quizzes`, `/courses/:id/assignments`. Teacher work is list → detail → individual student work: `/teacher/quizzes` → `/teacher/quizzes/:id` analytics → attempt page; same shape for assignments and submissions. Chat (`/chat`, `/teacher/chat`) is separate from teacher Inbox notifications (`/teacher/inbox`).

### Quiz flow (MCQ-only until AI)

```mermaid
sequenceDiagram
    actor T as Teacher
    actor S as Student
    participant API as API
    participant DB as PostgreSQL
    T->>API: Create quiz (MCQ questions, one correct option each)
    API->>DB: Save quiz + questions + options
    S->>API: Start attempt
    API->>DB: Snapshot questions into QuizAnswers (correct flags hidden)
    S->>API: Submit selected options
    API->>API: Auto-grade immediately
    API->>DB: Attempt = Graded + score
    API->>DB: TeacherInboxItem (QuizSubmitted)
    T->>API: GET /teacher/quizzes/{id}/analytics
    API-->>T: average/median/distribution/hardest questions/student results
```

### Help note → single chat flow

```mermaid
sequenceDiagram
    actor S as Student
    actor T as Teacher
    participant API as API
    S->>API: POST /quizzes/{id}/help or /assignments/{id}/help
    API->>API: Open/reuse the ONE teacher-student conversation
    API->>API: Post message with context hint (About: Quiz/Assignment X)
    API->>API: Create HelpRequest inbox item with conversationId
    T->>API: Open inbox item → chat page
    T->>API: Reply in same conversation
    S->>API: Reply in same conversation
```

### Delete confirmation flow

```mermaid
sequenceDiagram
    actor T as Teacher
    participant FE as Frontend
    participant API as API
    T->>FE: Click delete
    FE->>T: Modal: what will be deleted + password field
    T->>FE: Enter account password
    FE->>API: DELETE + X-Confirm-Password header
    alt wrong or missing password
        API-->>FE: 403, nothing deleted
    else correct password
        API-->>FE: 204, deleted
    end
```

### Where to read next

- [`AGENTS.md`](AGENTS.md) — guide and decision log for developers and AI agents working on this repo.
- [`docs/learnspace-base-contract.md`](docs/learnspace-base-contract.md) — API contract details.
- [`docs/later-list.md`](docs/later-list.md) — deliberately deferred work; do not build it early without asking.

## AI transcription (feature/ai_transcript)

Teacher uploads a lecture video → API returns 202 with status `Uploaded` → a
background worker claims it (`Transcribing`), calls the Python service in
`ai_services/`, validates the segments, and saves them (`Transcribed`, or
`Failed` with a clean error + manual retry). The lecture page shows the
transcript under the video (RTL Arabic, click a line to seek, current line
highlighted) and streams via a short-lived HMAC-signed URL with range support.

Run everything with Docker (copy `.env.example` to `.env` first;
`GEMINI_API_KEY` goes to the ai container only, or set `FAKE_TRANSCRIBE=true`):

```bash
make stack-up    # web :5173, api :5080, ai :8000, postgres :5433
```

Local dev without Docker: `make ai` (needs `pip install -r ai_services/requirements.txt`
and ffmpeg), then `make dev`. Lectures over 30 minutes are rejected for now.
