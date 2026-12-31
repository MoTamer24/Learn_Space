# LearnSpace Quiz System Design

Decided with Mohamed, 2026-12-31. Teacher quizzes first; student personalized practice later, built on the same approved pool and topics.

## Two products, not one

1. **Official teacher quiz**: same questions for all students, graded, teacher is accountable.
2. **Student practice quiz** (later): tailored to the student, ungraded, no per-quiz teacher approval because questions come from the already-approved pool.

## Sources

- Teacher slides/notes for the upcoming lecture + written objectives. Both.
- Transcript is not the source for a pre-lecture quiz; it is an additional source after the lecture (exit ticket / new questions).
- No internet question banks (unknown source, license, level).
- Reference material: only the part the teacher will teach from, generated questions for internal course use. Store the source with each question; source versioning / re-review flag deferred.
- Slide text is extracted once and stored; generation works from stored text in small batches.

## Approved pool

- AI generates draft questions from slides + objectives.
- Each draft carries: correct answer, why it is correct, and its source in the slides. This speeds review.
- Teacher reviews each question individually: approve, edit, or reject. Only approved questions enter the pool.
- Quick review screen with a counter of approved questions (e.g. "23 approved, enough for a quiz of 10"), small focused generation batches, keyboard-fast review.
- Manual question by teacher enters the pool approved (he wrote it).
- AI question on direct request must pass teacher approval before entering quiz or pool.
- **Hard rule: no unapproved question ever enters a graded quiz.**

## Topics, depth 3

- Level 1: core topics created by the teacher, few and stable (e.g. Linux, Bash, CI, Docker).
- Level 2: AI-proposed subtopics (e.g. Jenkins, GitHub Actions under CI), shown in a separate place for teacher approval; merge similar before display.
- Level 3: detail tag under the question only (e.g. "pipeline syntax"), AI-applied without separate approval. No level 4. Promotion of level 3 deferred; analytics on levels 1-2 only.
- Each question also has difficulty (easy/medium/hard). Personalization later uses accuracy per topic + difficulty.

## Quiz builder

- Specs page: lecture, topics, question count, difficulty distribution, teacher prompt.
- Auto-fill from the approved pool only; the prompt guides selection/ranking, never creates unapproved questions for a graded quiz.
- Preview before publishing; teacher can replace any question.
- Teacher can add a manual question, or request one from the model (approval required).

## Official quiz rules

- Graded, one attempt.
- Published quiz freezes a question snapshot; later pool edits do not change a live quiz.
- Shuffle question and option order per student. Ban "all of the above" style options so shuffling cannot break them.
- Open/close window plus per-student duration; student time ends at the earlier of the two.
- Answer key shown only after the window closes.
- Autosave answers and resume after disconnect, so one attempt is not lost to a technical failure.

## Deferred

- Similarity detection / question variants.
- Source versioning and "needs re-review" flag (store source only for now).
- Level-3 topic promotion.
- Student personalized practice quizzes.

## Implementation order

1. Slide text extraction + storage.
2. Pool model + generation with source/explanation + quick review screen with approved counter.
3. Quiz builder specs + auto-fill + preview/replace.
4. Publish snapshot, shuffle, window + duration, one attempt, autosave/resume.
5. Level-2 subtopic approval queue; level-3 tags.
