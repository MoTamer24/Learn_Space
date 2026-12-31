# UI/UX overhaul — feature/uiux-overhaul

Experiment branch from `feature/learnspace-base`, requested by Mohamed with full
decision freedom ("fix what is wrong, especially UX not just colors").
Guidance applied manually from the UI UX Pro Max skill he collected
(progress tracking, clear hierarchy, structured learning colors,
micro-interactions, active nav states, skeleton loading, reduced-motion,
deep-linkable URLs). The skill itself was not installed or executed.

## Audit findings → fixes

### Navigation & shell
- Mobile nav was a cramped horizontal scroll strip with icons hidden.
  → Proper slide-in drawer with hamburger toggle, scrim, Escape-to-close,
  body scroll lock, closes on route change.
- No skip link; route changes kept scroll position and focus.
  → Skip-to-content link, scroll-to-top, focus moves to main, and
  `document.title` updates per page.

### Feedback & loading
- Loading was a bare spinner box on every page.
  → Skeleton cards with shimmer (disabled under `prefers-reduced-motion`),
  screen-reader label kept.
- Success feedback was an inline banner that is easy to miss after
  scrolling (or inside a modal that just closed).
  → Toast notifications (bottom-right, dismissible, aria-live) fired from
  `useAction` success messages. Errors stay inline next to the form.

### Findability
- Explore/Teachers search + subject/level filters lived only in state:
  refresh or sharing a link lost them.
  → Filters are deep-linkable URL params (`?q=`, `?subject=`, `?level=`),
  with a result count and a one-click "Clear filters" (also added to the
  shared list controls used by teacher/student lists).
- Empty filter results gave no next step. → Hint text added.

### Quiz safety (highest-stakes flow)
- Answers existed only in memory: closing/refreshing the tab mid-quiz
  lost everything, and long quizzes had no way to jump between questions.
  → Answers autosave to `localStorage` per attempt and restore on return,
  cleared on submit; `beforeunload` warning while in progress;
  question navigator chips (answered = green) that scroll to the question.

### Lecture page
- Transcript was a long RTL list with no way to find a word.
  → Transcript search with matching-line count, empty-match message, and
  copy-transcript (with timestamps) button.
- No playback-speed control. → 0.75×–2× speed chips.

### Auth forms
- Passwords had no visibility toggle; register gave no live length feedback.
  → Show/Hide toggle on login + register; live "N more characters" hint.

## Deliberately unchanged
- Backend/API contract, routes, roles, calm slate/indigo palette with muted
  per-area accents (orange/red stay reserved for danger/warnings).
- No merge, no PR — branch only, for Mohamed to review and test.
