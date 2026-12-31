# LearnSpace — Later List

Items intentionally deferred from the first functioning base. “Later” means designed for where practical, but not implemented in the base unless Mohamed explicitly moves it into scope.

## Video, files, security, and privacy

- Advanced private-video protection: expiring signed streaming URLs, stricter playback/session controls, watermarking/DRM if ever justified.
- Chunked/resumable uploads for very large lecture videos.
- Video transcoding, adaptive streaming (HLS/DASH), generated thumbnails, duration/metadata extraction, and captions.
- Object storage (S3-compatible) and CDN delivery instead of local disk.
- Upload quotas, storage lifecycle/cleanup, backups, and restore testing.
- Malware/content scanning for uploaded files.
- Refresh-token rotation with secure cookies, email verification, password reset, rate limiting, audit logs, and optional 2FA.
- Privacy controls: parent-link consent, data export/deletion, retention rules, and a full authorization/privacy review.

## AI learning features

- Egyptian Arabic speech-to-text with timestamps.
- Lecture summarization and structured knowledge extraction.
- ~~Chunking, embeddings, RAG chat, citations~~ — done in Phase 3 (branch RAG).
- AI-generated question pool with teacher approval.
- Personalized weak-topic quizzes and mastery analytics.
- Automatic topic tagging/classification beyond the teacher-approved topic list.
- Online quiz camera cheat detection.
- Long-lecture slicer that creates small labeled videos/playlists.

## Roles and platform features

- Admin interface and platform moderation/teacher verification.
- Parent interface: linked-student progress, grades, and notifications.
- Staff as a BOT/assistant with explicit scoped permissions and actions.
- Payments, subscriptions, invoices, and group pricing.
- Attendance/check-in and live-session management.
- Notifications.
- Reviews and ratings.
- Arabic UI, RTL layout, and full internationalization.

## Assessment improvements

- Advanced proctoring and lockdown controls.
- Question-bank import/export.
- Randomized question/option ordering and larger question pools.
- More question types beyond MCQ and written answers.

## Production readiness

- CI/CD, production deployment, monitoring, structured logging, alerting, and load testing.
- Database backup/restore drills and disaster-recovery plan.
- Accessibility audit and broader browser/device testing.


## Teacher time management (added 2026-12-22)

- Warn a teacher when two groups or class sessions overlap in the same time slot.
- Show the conflicting course/group/session before saving, and let the teacher adjust the schedule.
- Later, add a weekly teacher timetable view across all courses/groups to help manage time.
