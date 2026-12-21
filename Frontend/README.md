# LearnSpace Frontend

React + TypeScript + Vite frontend for the LearnSpace base application. It talks to the
ASP.NET Core API described in `../docs/learnspace-base-contract.md`.

## Run locally

Prerequisites: Node.js 18+ and the LearnSpace backend running on `http://localhost:5080`.

```bash
npm install
npm run dev
```

Open http://localhost:5173.

The API base URL defaults to `http://localhost:5080/api`. To point at another backend,
copy `.env.example` to `.env` and change `VITE_API_BASE_URL`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite dev server on port 5173 |
| `npm run build` | Typecheck and build for production into `dist/` |
| `npm run preview` | Preview the production build on port 5173 |
| `npm run typecheck` | Run TypeScript checks only |

## Demo accounts (seeded by the backend)

| Role | Email | Password |
| --- | --- | --- |
| Teacher | `teacher@learnspace.dev` | `Dev@12345` |
| Student | `student@learnspace.dev` | `Dev@12345` |

## What is included

- Login/register with Student/Teacher role, persisted JWT session, role route guards, logout.
- Teacher setup/profile (subjects, levels, teaching type, bio, logo/banner).
- Student dashboard, course explore/search, teachers list, teacher space, my courses.
- Course detail with group choice and one-click enrollment.
- Lecture page with authenticated video playback, resources (files + external links), and progress.
- Manual quiz taking with timer, submit, and result; assignment file submission.
- To do and grades from the API.
- Teacher dashboard, add/edit/publish course with cover upload.
- Course management: groups, topics, lectures, video upload, resources, assignments.
- Manual quiz builder (MCQ/written, options, correct answer, topic, points).
- Students list and grading for written quiz answers and assignment submissions.

Reviews, notifications, payments, and AI features are intentionally not part of this base.
