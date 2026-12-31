# LearnSpace base contract

Base URL: `http://localhost:5080/api`. JSON uses camelCase. Errors are ProblemDetails (`title`, `detail`, `status`). Auth is `Authorization: Bearer <accessToken>`.

## Auth and catalog
- `POST /auth/register` `{email,password,displayName,role:"Student"|"Teacher",phone?}` -> user DTO.
- `POST /auth/login` `{email,password}` -> `{accessToken,expiresAt,user:{id,email,displayName,role,studentCode?,teacherProfileComplete}}`.
- `GET /auth/me` -> same user DTO.
- `GET /catalog/subjects`, `GET /catalog/levels` -> `[{id,name}]`.
- `GET /teachers?search=&subjectId=` -> teacher summaries with subjects/levels/courseCount.
- `GET /teachers/{id}` -> teacher detail + published courses.
- `PUT /teachers/me/profile` `{displayName,bio,accentColor,teachingType,subjectIds,levelIds}`.
- `POST /teachers/me/logo` multipart `file`; `POST /teachers/me/banner` multipart `file`.
- `GET /teachers/{id}/logo`, `GET /teachers/{id}/banner` -> image.

## Courses, groups, enrollment
Course DTO includes teacher, subject, level, status, coverUrl, dates, groups (with schedules/capacity/enrolledCount), counts, `isEnrolled`, `enrolledGroupId`, `progressPercent`.
- `GET /courses?search=&subjectId=&levelId=&teacherId=` published courses.
- `GET /courses/{id}` published or owner draft.
- `GET /teachers/me/courses` teacher courses incl drafts.
- `POST /courses` teacher `{title,description,subjectId,levelId,startDate,endDate,groupName,groupCapacity,schedules:[{dayOfWeek,startTime,endTime}]}` creates draft + default group.
- `PUT /courses/{id}` same course fields without group fields.
- `POST /courses/{id}/publish`, `POST /courses/{id}/unpublish`.
- `POST /courses/{id}/cover` multipart `file`; `GET /courses/{id}/cover`.
- `GET /courses/{id}/groups`; `POST /courses/{id}/groups` teacher `{name,capacity,isDefault,schedules}`; `PUT /courses/{courseId}/groups/{groupId}` same.
- `POST /courses/{id}/enroll` student `{groupId?}` -> enrollment (201 new, 200 existing).
- `GET /enrollments/me` -> enrollments with course/group/progress.
- `GET /courses/{id}/students` owner -> students with email/group/enrolledAt/progress.

## Topics, lectures, resources
- `GET /courses/{id}/topics` owner/enrolled; `POST` teacher `{name,description}`; `PUT /courses/{courseId}/topics/{topicId}`; `DELETE` same.
- `GET /courses/{id}/lectures` owner all, enrolled published only. Lecture DTO includes resources, video metadata/status, progress, attached quizzes.
- `POST /courses/{id}/lectures` teacher `{title,description,sortOrder,scheduledAt,status}`.
- `PUT /courses/{courseId}/lectures/{lectureId}` same; `DELETE` same.
- `POST /courses/{courseId}/lectures/{lectureId}/video` multipart `file` (basic private upload).
- `GET /courses/{courseId}/lectures/{lectureId}/video` owner/enrolled, binary; frontend fetches with auth and uses object URL.
- `POST /courses/{courseId}/lectures/{lectureId}/resources/link` `{title,url,sortOrder}`.
- `POST /courses/{courseId}/lectures/{lectureId}/resources/file` multipart `title,file,sortOrder`.
- `GET /courses/{courseId}/lectures/{lectureId}/resources/{resourceId}/download` owner/enrolled binary.
- `DELETE /courses/{courseId}/lectures/{lectureId}/resources/{resourceId}` teacher.
- `PUT /courses/{courseId}/lectures/{lectureId}/progress` student `{isCompleted,watchSeconds}`.

## Manual quizzes
Quiz DTO includes course/lecture/topic, title, instructions, status, dueAt, durationMinutes, totalPoints, questionCount, attempt summary for student. Teacher detail includes questions/options/correct answers. Student attempt questions never include correct flags.
- `GET /courses/{id}/quizzes` owner all, enrolled published.
- `POST /courses/{id}/quizzes` teacher full builder payload `{lectureId,topicId,title,instructions,dueAt,durationMinutes,status,questions:[{topicId,type:"MultipleChoice"|"Written",prompt,points,explanation,options:[{text,isCorrect}]}]}`.
- `GET /quizzes/{id}` owner detail or enrolled published summary.
- `PUT /quizzes/{id}` teacher full builder payload (only before attempts exist).
- `DELETE /quizzes/{id}` teacher (only before attempts exist).
- `POST /quizzes/{id}/attempts` student -> attempt with deadline/questions; existing attempt returned.
- `GET /attempts/{id}` student own or course owner.
- `POST /attempts/{id}/submit` student `{answers:[{questionId,selectedOptionId,textAnswer}]}`.
- `GET /quizzes/{id}/attempts` owner.
- `POST /attempts/{id}/grade` owner `{feedback,answers:[{answerId,awardedPoints,teacherNote}]}` for written answers.

## Assignments and learning views
- `GET /courses/{id}/assignments` owner all, enrolled published; includes my submission summary.
- `POST /courses/{id}/assignments` teacher `{title,instructions,dueAt,maxPoints,status}`.
- `PUT /assignments/{id}`, `DELETE /assignments/{id}` teacher.
- `POST /assignments/{id}/submission` student multipart `file` (+ optional `note`).
- `GET /assignments/{id}/submissions` owner; `GET /submissions/{id}` owner/student own.
- `GET /submissions/{id}/download` owner/student own binary.
- `POST /submissions/{id}/grade` owner `{score,feedback}`.
- `GET /learning/todo` student -> quiz/assignment items across enrolled courses.
- `GET /learning/grades` student -> overall + per-course graded/pending items.
- `GET /dashboard/student`, `GET /dashboard/teacher` -> stats, courses, upcoming work/grading, weekly schedule.

## Teacher workspace (2026-12-22)

- Quizzes are **MCQ-only** until the AI features arrive; written questions are rejected by the API and auto-grading is immediate.
- `GET /api/teacher/quizzes` — teacher quiz list with attempt/submitted counts and average percent.
- `GET /api/teacher/quizzes/{id}/analytics` — completion, average/median/high/low percent, score distribution, per-question correct percent and option distribution (hardest first), and per-student results with group.
- `GET /api/teacher/assignments` and `GET /api/teacher/assignments/{id}` — assignment list/detail with enrolled/submitted/graded counts and submissions with group.
- Teacher inbox: `GET /api/teacher/inbox`, `POST /api/teacher/inbox/{id}/read`, `POST /api/teacher/inbox/read-all`. Quiz/assignment submissions create inbox items automatically.
- Student help notes: `POST /api/quizzes/{id}/help` (`{message, questionId?}`) and `POST /api/assignments/{id}/help` (`{message}`) create a help-request inbox item for the course teacher.

## Mini chat (2026-12-22)

- `GET /api/conversations`, `POST /api/conversations`, `GET /api/conversations/{id}` (marks read), `POST /api/conversations/{id}/messages`.
- A student help note opens/reuses a conversation with the course teacher in that quiz/assignment context and posts the note as the first message; the teacher inbox item carries `conversationId`.
- Assignment detail submissions are flat `SubmissionDto[]` including `groupName`.

## Assignment attachments + single chat (2026-12-22)

- Teacher assignment attachments: `POST /api/assignments/{id}/attachments` (multipart `file`, optional `title`), `DELETE /api/assignments/{id}/attachments/{attachmentId}`, `GET /api/assignment-attachments/{attachmentId}/download` (owner or enrolled student). `AssignmentDto.attachments` lists them for in-web preview with download fallback.
- Chat is one conversation per teacher-student pair. Each message carries optional context (`contextTitle`, `courseId`, `quizId`, `assignmentId`) shown as a hint in the single chat.

## Delete confirmation (2026-12-22)

- Teacher DELETE endpoints (topics, lectures, lecture resources, quizzes, assignments, assignment attachments) require the `X-Confirm-Password` header with the teacher's account password, verified server-side. Missing/wrong password returns 403 and nothing is deleted.

## Transcription endpoints (feature/ai_transcript)

- `POST /api/courses/{courseId}/lectures/{lectureId}/video` now returns **202**
  with the lecture DTO; `videoStatus` starts as `Uploaded`, `hasVideo` is true.
- `GET .../lectures/{lectureId}/transcription` → `{lectureId,status,error,attempts,language,durationSeconds,segmentCount}` (teacher/enrolled).
- `GET .../lectures/{lectureId}/transcript` → `{lectureId,status,error,language,durationSeconds,segments:[{index,start,end,text}]}` ordered by index.
- `POST .../lectures/{lectureId}/transcription/retry` (teacher owner) → 202 status DTO.
- `GET .../lectures/{lectureId}/video-url` → `{url,expiresAt}` signed URL (teacher/enrolled).
- `GET .../lectures/{lectureId}/video-signed?exp&sig` → video stream, range supported, signature+expiry validated.
- Lecture DTO gained `hasVideo` and `transcriptionError`; `videoStatus` values:
  `None|Uploaded|Transcribing|Transcribed|Failed`.

## RAG Phase 3 (branch RAG, 2026-12-31)

- Indexing: after transcription, segments are chunked (~180 words, 30 overlap,
  timestamps preserved) into `TranscriptChunk` rows (Pending, embedding NULL),
  embedded in the background to Ready/Failed. Lecture DTO/status gained
  `indexingStatus` (`None|Pending|Indexing|Ready|Failed`) + `indexingError`.
  Embedding dimension is fixed at **768** (`RagConstants.EmbeddingDimension`,
  AI service `EMBED_DIMENSION`; default `gemini-embedding-001` free tier).
- `GET .../lectures/{lectureId}/indexing` → `{lectureId,status,error,chunkCount,readyChunkCount}`.
- `POST .../lectures/{lectureId}/reindex` (teacher owner) → 202, rebuilds chunks from segments.
- `POST /api/courses/{courseId}/chat` `{question}` (enrolled/owner only) →
  `{question, answer}` messages; answer citations are
  `[{chunkId,lectureId,lectureTitle,startSeconds,endSeconds}]`. Retrieval is
  restricted to that course's Ready chunks (pgvector cosine, top 6). 409 when
  nothing is indexed yet. Conversations are stored per student+course.
- `GET /api/courses/{courseId}/chat/history` → stored messages with citations.
- `POST .../lectures/{lectureId}/generate-quiz` (teacher) `{count,topicId?,topic?}`
  → AI draft questions saved in the pool (`QuizId=null`, `Source=Ai`,
  `Status=Draft`, source timestamps). MCQ-only, 4 options, one correct.
- `GET /api/courses/{courseId}/question-pool?status=` (teacher) → pool questions.
- `POST .../question-pool/{id}/approve|reject`, `PUT .../question-pool/{id}`
  (teacher) → review/edit. Approved questions form the pool personalized
  quizzes assemble from in Phase 4.
- AI service gained `/chunk`, `/embed`, `/chat`, `/quiz`; providers switch by
  env (`TRANSCRIBE_PROVIDER`, `EMBED_PROVIDER`, `LLM_PROVIDER`), keys only in
  the ai container. `FAKE_AI=true` (or `FAKE_TRANSCRIBE=true`) = keyless fake mode.
- Improvements (2026-12-31, Mohamed's list): indexing status also returns
  `autoPoolStatus` (`None|Generating|Ready|Failed`), `autoPoolError`,
  `poolQuestionCount`. When indexing first reaches Ready, 10 draft questions
  are auto-generated into the pool once per lecture (guarded by
  `AutoPoolStatus`; failures are stored, never loop-retried; manual
  generation still available). Each AI question carries an AI-suggested
  topic (`suggestedTopic`): auto-linked when it matches an existing course
  topic, else shown for the teacher to accept
  (`POST .../question-pool/{id}/accept-topic`, creates/links the topic) or
  edit via the existing PUT (`suggestedTopic` field).
- Quiz language follows the lecture transcript (Arabic-script detection);
  chat answer language follows the student's question. English lecture →
  English questions; Arabic lecture → Arabic with English terms. AI service
  `/chat` and `/quiz` accept optional `language: "ar"|"en"`.
- `POST /api/courses/{courseId}/assemble-quiz` (teacher)
  `{title, lectureIds, count, topic?, durationMinutes}` → creates a Draft
  quiz copied from **Approved** pool questions matching the lectures/topic.
  409 with available-vs-requested counts when not enough are approved;
  drafts are never silently used. Response `{quizId,title,questionCount}`.
- Transcript UI is a karaoke window (lines around the spoken one, following
  playback) with a Show all/less toggle; click-to-seek unchanged.
