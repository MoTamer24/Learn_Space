# AGENTS.md — LearnSpace guide for developers and AI agents

This file is the manifest for anyone (human or AI agent) working on LearnSpace. Read it before changing code. It exists so decisions stay consistent and agents do not undo each other's work.

## What LearnSpace is

LearnSpace is Mohamed's graduation project: an AI lecture-to-knowledge learning platform. The long-term idea is a personalized learning experience per student — Egyptian Arabic lectures are transcribed, summarized, indexed for RAG chat with citations, and turned into topic-tagged/personalized quizzes with mastery analytics (the "closed learning loop").

**Current state:** the non-AI base application plus, on `feature/ai_transcript`, automatic lecture transcription. Teachers publish courses/groups/lectures, students enroll, watch lectures, take manual MCQ quizzes, submit assignments, message teachers, and track progress/grades. AI features come later, on top of this base.

Read next, in order:

1. [`README.md`](README.md) — run instructions, architecture diagrams, domain model.
2. [`docs/learnspace-base-contract.md`](docs/learnspace-base-contract.md) — API contract.
3. [`docs/later-list.md`](docs/later-list.md) — deliberately deferred work. Do not build it early without asking Mohamed.

## How to work with Mohamed

- **Plan first.** For build/fix work, agree the plan and say exactly what you will do before implementing. He stopped an agent for jumping straight to execution.
- Match his language: often informal Egyptian Arabic, sometimes English. Technical terms can stay in English.
- He learns big-picture-first: story and why before details.
- Be direct and realistic; no sugarcoating, no fake "done". Report exactly what was verified and what was not. Passing tests here is not his acceptance — he retests himself and sends problem documents/screenshots.
- Verify deliverables where he will actually open them. Audit the whole thing when he reports a visible defect, not just the one spot.
- Security-conscious, least-privilege: narrow access, branch-and-review, never ask for tokens/passwords/secrets in chat.
- Do not open a pull request unless he explicitly says yes. Work lands on branch `feature/learnspace-base`.
- UI/UX matters a lot to him. "Text on white screen" is a failure. Keep the ink + ember design system (below) and think like a product designer: list → detail → individual item, separate pages instead of inline expansion, clear primary actions.

## Repository layout

```text
Backend/LearnSpace.Api/   ASP.NET Core 10 API (modular monolith)
  Common/                 Input rules, ProblemDetails errors, storage/uploads, password confirmation
  Data/                   AppDbContext, migrations, seed data
  Modules/Identity/       Users, roles, JWT, profiles
  Modules/Catalog/        Subjects, levels, teacher profiles, courses
  Modules/Groups/         Study groups, schedules, class sessions
  Modules/Enrollment/     Enrollments + central course-access check
  Modules/Content/        Topics, lectures, video, resources, progress
  Modules/Assessments/    Quizzes, analytics, assignments, attachments, inbox, chat, learning views
Frontend/                 React 18 + TypeScript + Vite
  src/App.tsx             Routes + role guards
  src/api.ts              JWT fetch client, error parsing, blob download/preview
  src/auth.tsx            Auth state
  src/components.tsx      Shell/nav, cards, KPI, week view, modals, delete-password modal
  src/pages/              Auth, Student, Teacher, TeacherWork, Messages
docs/                     API contract + later list
Makefile                  make setup / dev / backend / frontend / build / db-*
```

## Run and verify

```bash
make setup   # first time: npm install + dotnet restore
make dev     # PostgreSQL (Docker :5433) + API (:5080) + frontend (:5173)
make build   # backend + frontend build (auto-installs frontend deps if lockfile changed)
```

- Development API auto-applies EF migrations and seeds demo data on a fresh DB. Demo password: `Dev@12345` (accounts in README).
- After `git pull`, frontend dependencies may have changed; `make dev`/`make build` detect lockfile changes and run `npm install`. If Vite says an import cannot be resolved, run `make setup`.
- Before claiming done: `make build` plus a fresh-database API E2E covering the flows you touched. State clearly what you did not verify (e.g. no live browser test).

## Decisions log — do not relitigate without asking

| Decision | Rule |
|---|---|
| Architecture | One-project modular monolith (.NET + PostgreSQL + React). No microservices in the base. |
| Groups | Groups are cohorts/sections **inside** a course. Content lives on the course; schedule/capacity live on the group; **one enrollment record** links student + course + group. A default "Main group" keeps enrollment one-click. |
| Enrollment | Free Enroll button, no payment in the base. Capacity checked. Idempotent. |
| Lectures | Real uploaded video files (basic version). External links are resources, not the lecture itself. Advanced video protection/streaming is on the later list. |
| Quizzes | **MCQ-only until AI features.** Written questions are rejected by the API. Auto-graded immediately. One timed attempt. Teacher sees analytics, not a grading queue. Question model keeps `Source` (Manual/Ai) and topic tags for the AI future. |
| Quiz editing | A quiz cannot be edited/deleted after attempts exist. |
| Assignments | Manual file submission + teacher grading/feedback. Teacher can attach files/images; students preview in-web with download fallback. Replace before deadline; no replace after deadline/grading. |
| To do | Action list only: not-started/in-progress quizzes and not-submitted assignments. Submitted/graded work lives in Grades/course pages, never back in To do. |
| Progress | Computed from real activity only. No fake data, no fake reviews/notifications. |
| Inbox vs Chat | Teacher **Inbox** = notifications (submissions, help requests). **Chat** is separate in the main nav. |
| Chat model | **One conversation per teacher-student pair.** Context (quiz/assignment/course) travels on each message as a hint chip, not as separate mini-chats. Help notes post into that single chat and also create an inbox item linking to it. |
| Deletes | Teacher deletes require the account password, verified server-side via `X-Confirm-Password` header. Frontend uses a password modal, never `window.confirm`, never stores/logs the password. |
| Roles | Student/Teacher are the product. Admin/Parent/Staff entities exist but are dormant; Staff may become a BOT later. Do not build Parent/Admin UI in the base. |
| Language | English UI for now. Arabic/RTL later. |
| Topics | Teacher-approved/static topics per course, not freely AI-generated per item. |
| Schedule conflicts | Teacher timetable/conflict warnings are **later** (see later list), not base scope. |
| Design system | Calm slate/indigo primary with diverse muted accents (quizzes violet, assignments amber, lectures teal, inbox sky, chat teal, danger rose), soft gradient washes and KPI/course/week/chat elements. Orange/red are reserved for warnings/danger, not everyday actions — Mohamed found the hot orange look too much. Professional and modern, readable contrast, responsive. |

## Backend conventions

- Thin controllers: routing, authorization, status codes. Services own validation, ownership/access checks, transactions.
- One input style everywhere: request DTO records with DataAnnotations (`[param:...]`), shared `Common/Input.cs` normalization, services throw `AppException`, middleware renders ProblemDetails. No ad-hoc `{ error = ... }`, no controller try/catch for expected errors.
- Never return EF entities. DTOs are the contract; if you change a DTO, update the frontend mapping and `docs/learnspace-base-contract.md` in the same change. Past bugs came from DTO wrapper mismatches (`{teacher, courses}`, `attempt.answers` vs `questions`, wrapped submissions) — check both sides.
- GUID IDs, UTC `DateTime`, `DateOnly`/`TimeOnly` where appropriate, enums stored as strings.
- `CancellationToken` threaded through service methods.
- Course access goes through `EnrollmentService` (`RequireCanViewAsync` / `RequireOwnerAsync`). Retrieval/content must stay restricted to owner/enrolled students — this isolation is a hard requirement, especially for future RAG.
- Uploads go through `UploadValidator` kinds (Image/Video/Document/Submission) and `IStorageService`. Content type comes from the extension, not the client claim.
- New entity/field ⇒ EF migration in `Data/Migrations` plus model snapshot. Never edit an already-applied migration to change schema; add a new one.
- Seed data must stay consistent with current rules (e.g. seed quiz is MCQ-only).
- Known warning: `NU1903` for transitive `Microsoft.Bcl.Cryptography`. Do not suppress it; fixing it is a separate dependency task Mohamed has not yet approved.

## Frontend conventions

- Routes mirror the product structure: student course subpages (Overview/Lectures/Quizzes/Assignments); teacher list → detail/analytics → individual student work; separate add/edit pages instead of inline forms under lists; lecture list is simple names opening a lecture manage page.
- Keep DTO types honest: define interfaces matching the API exactly, including wrappers. Audit mappings when touching a page.
- Every list that can grow gets search/filter/sorting. Every destructive action uses the password delete modal. Help/ask-teacher is a bottom button opening a modal.
- Modals: focus the first real field once on open; the focus trap must not re-run on every keystroke (a past bug sent focus to the × per letter). Escape/backdrop close, focus restore.
- File preview: PDF iframe, image, text/code, DOCX raw text only via `mammoth.extractRawText` — never render unsanitized HTML from user files. Always keep a download fallback.
- No fake features or later-scope UI. Empty/loading/error states are part of the design, with the ink + ember styling.
- Accessibility: labels, focus-visible rings, contrast on gradients (white on dark, dark on tints), keyboard-friendly controls, responsive mobile layout.

## Testing checklist for changes

Cover what you touched, at minimum:

- Auth: register/login per role, teacher setup saves.
- Course/group/enrollment: create, publish, enroll with group choice, capacity.
- Lecture: upload video, enrolled-only access (403 for non-enrolled, 401 anonymous), resources, progress.
- Quiz: MCQ-only enforced, attempt hides correct flags, submit auto-grades, analytics numbers, To do removal.
- Assignment: attachments preview/download, submission, late/replace rules, grading, To do removal.
- Inbox/chat: submission and help items appear, help lands in the single chat with context, replies and unread counts both ways.
- Deletes: no password → 403, wrong password → 403 and item kept, correct password → deleted.
- Permissions: student cannot create courses; other teacher cannot touch another teacher's course/students/attempts.

## Git and delivery

- Branch: `feature/learnspace-base`. Commit locally with a clear message, push to that branch, verify the remote head moved.
- Do not commit `bin/`, `obj/`, `node_modules/`, `dist/`, `storage/`, `.env`, or secrets. Check `git status` before committing.
- Do not open a PR, merge to `master`, or broaden GitHub access without Mohamed's explicit approval.
- Report: what changed, what was verified (build/E2E specifics), remote branch/head, and known remaining limits.

## Explicitly later — do not build early

AI transcription/summarization/RAG/citations, AI question pool and personalized quizzes, mastery analytics, cheat detection, lecture slicer, payments, live sessions/attendance, notifications beyond inbox/chat, reviews/ratings, Parent/Admin UI, Staff BOT, Arabic/RTL, advanced video protection, refresh tokens, schedule-conflict warnings/timetable. Full list with reasoning: [`docs/later-list.md`](docs/later-list.md). If a request seems to need one of these, ask Mohamed first and keep the base working without it.

## AI transcription decisions (feature/ai_transcript)

- `ai_services/` was an empty gitlink (no `.gitmodules`, no teammate code), so the
  FastAPI service there is new; there was no `transcribe.py`/RAG code to preserve.
- One status: `Lecture.VideoStatus` = None/Uploaded/Transcribing/Transcribed/Failed
  (+ `TranscriptionError`, attempts). Legacy `Ready` rows migrate to `Uploaded`.
- The Lectures table is the queue: worker claims oldest Uploaded (Transcribing +
  save before calling Python), resets Transcribing→Uploaded on startup, manual
  retry only, no broker. Single API instance assumed for claiming.
- Python contract: `POST /transcribe {lectureId,path}` (path relative to
  `LECTURES_DIR`, escapes rejected) → `{duration,language,segments}` seconds.
  FFmpeg mono 16 kHz temp audio, >30 min rejected, Gemini `gemini-transcribe-1`
  verbatim + word timestamps + `ar-EG`, ~10s segments. `FAKE_TRANSCRIBE=true`
  for keyless testing. `GEMINI_API_KEY` only in the ai container env.
- Worker validates segments (non-empty, ordered, within duration, ≥80% coverage)
  and replaces old segments + status in one SaveChanges.
- Video: signed HMAC URL (30 min, `Ai:VideoSigningKey` from env in real deploys)
  issued only to teacher/enrolled students; range processing on. The old
  JWT video endpoint still works.
- Root `docker-compose.yml`: api + ai + pgvector/pgvector:pg17, shared lectures
  volume (ai read-only), persistent DB volume. `.env` is gitignored.
- Still later: summary, personalized quizzes, mastery analytics (Phase 4).

## RAG Phase 3 decisions (branch RAG, 2026-12-31)

- Workflow, not agent: chunk → embed → retrieve → answer/generate. The
  Phase 4 planner will be a bounded agent over stored events; the
  Obsidian-style knowledge graph is a helper projection, never source of truth.
- Segments are source of truth; `TranscriptChunk` is a rebuildable projection
  (Pending with NULL embedding → Ready/Failed; never zero vectors). pgvector
  in the same Postgres (no ChromaDB in the platform; the college prototype in
  `ai_services/rag/` contributed chunking/quiz/prompt rules).
- Embedding dimension fixed at 768 (`RagConstants.EmbeddingDimension` =
  `EMBED_DIMENSION`); default `gemini-embedding-001` free tier. Changing
  model/dimension means re-embedding everything (reindex per lecture).
- Provider interfaces in the AI service: Transcriber / Embedder / LLM switch
  by env (`TRANSCRIBE_PROVIDER`, `EMBED_PROVIDER`, `LLM_PROVIDER`); local e5
  is an optional Embedder implementation, not required (Mohamed's device).
  `FAKE_AI=true` runs embed/chat/quiz keyless for E2E.
- Retrieval isolation is hard: chat searches only the requested course's
  Ready chunks, after `RequireCanViewAsync`. Citations carry lecture +
  timestamps from chunk data, not from model text.
- AI quiz questions land as Draft in a pool (`QuizId=null`, Source=Ai, source
  timestamps); teacher approves/edits/rejects. Approved pool feeds Phase 4
  personalized quizzes. Chat history is stored per student+course for Phase 4.
- Auto-pool (2026-12-31): indexing Ready triggers one automatic draft
  generation (10 questions) per lecture, guarded by `Lecture.AutoPoolStatus`
  so restarts/reindex never loop; interrupted generation is marked Failed,
  not silently retried. AI suggests a topic per question (`SuggestedTopic`);
  the teacher accepts (creates/links `CourseTopic`) or edits — topics are
  suggested, not freely imposed. One-click assembly
  (`POST .../assemble-quiz`) copies **Approved** pool questions only and
  409s with counts when short; drafts never assemble silently.
- Language follows content: quiz language = lecture transcript language,
  chat answer language = question language (Arabic-script ratio detection in
  both .NET and the AI service). No fixed Arabic output.
