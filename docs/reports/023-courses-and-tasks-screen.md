# 023 — Courses and tasks: screen (P1-08)

Date: 2026-12-01 · Prompt: [`../prompts/023-courses-and-tasks-screen.md`](../prompts/023-courses-and-tasks-screen.md)

## 1. Files

- New:
  - `src/data/courses/`: `courses.ts` (reads and writes), `coursesSchemas.ts` (Zod limits,
    row schemas, error codes), `coursesErrors.ts` (database error → code),
    `coursesSchemas.test.ts`.
  - `src/domain/courses/`: `taskList.ts` (grouping and order), `taskList.test.ts`.
  - `src/features/courses/`: `CoursesPage.tsx`, `CourseCard.tsx`, `TaskRow.tsx`,
    `TextForm.tsx`, `WriteFailed.tsx`, `useCourses.ts`, `CoursesPage.module.css`.
  - `src/locales/{en,tr}/courses.json`.
  - `e2e/courses.spec.ts`.
  - `docs/prompts/023-courses-and-tasks-screen.md`, this report.
- Moved: `src/features/auth/TextField.tsx` and `.module.css` → `src/shared/ui/` (`git mv`).
  The courses feature uses it too, and a feature may not import another feature (ADR-0029).
- Changed:
  - `src/app/App.tsx` (route `/courses`), `src/app/layout/menu.ts` (no longer "coming
    soon"), `src/app/i18next.d.ts` (namespace `courses`), `.oxlintrc.json` (lint block for
    the new feature).
  - `src/features/auth/SignInPage.tsx`, `SignUpPage.tsx` (TextField import).
  - `docs/UI_UX.md` §2.3 (decisions of this task), `docs/ARCHITECTURE.md` (shared/ui list),
    `docs/CURRENT_STATE.md`.

No migration and no new table: the screen uses `courses` and `tasks` from P1-07.

## 2. The screen

- "New course" card at the top; then one card per active course and a card "Tasks without a
  course"; at the bottom a collapsed "Archive (n)".
- Course card: Rename (form in the card), Archive; its tasks; a one-line "New task" form.
- Task row: checkbox (done), Edit (title and course), Delete (confirmed in the row).
- Done tasks: struck through, secondary colour, below the open ones; marking done is an
  optimistic update (undone if saving fails).
- Validation: Zod before sending (empty, too long; taken course name compared like the
  database index). The database checks again; `23505` becomes "you already have a course
  with this name". Other failures show "Could not save" with the pink icon.
- Data: TanStack Query; every write refetches both lists (ADR-0009).

## 3. Tests

- Vitest (138/138; 19 new: 17 in the two files below, plus the existing lint-block and
  locale checks that now also run for the new feature):
  - `taskList.test.ts`: order of open and done tasks, reopening, grouping, archived courses
    hiding their tasks, tasks with an unknown course.
  - `coursesSchemas.test.ts`: limits (50/51, 200/201, Turkish letters, trimming), name
    comparison (including the #84 `İ` limitation, same as the database), error mapping,
    row parsing.
- Playwright (13/13, 1 new, `courses.spec.ts`): sign up; empty state; add a course; a
  taken name and an empty name are refused; add two tasks; mark one done (moves to the
  bottom, still done after a reload); edit a task (new title, moved out of the course);
  rename, archive, restore; delete a task.
- Typecheck, lint pass. Build passes with the known chunk-size warning (P1-14).
- Visual check: a full-page screenshot in Turkish with sample data (temporary test, removed).

## 4. Bugs found and fixed during the task

- Typing a second task while the first was saving: the field was cleared when the first save
  finished. Now it is cleared only if it still holds the submitted text.
- The checkbox changed only after the server answered; now an optimistic update.
