# 023 — Courses and tasks: screen (P1-08) (v2)

Date: 2026-12-01 · Prompt: [`../prompts/023-courses-and-tasks-screen-v2.md`](../prompts/023-courses-and-tasks-screen-v2.md)
· Previous round: [`023-courses-and-tasks-screen.md`](023-courses-and-tasks-screen.md)

## 1. Files

- Changed:
  - `src/features/courses/TextForm.tsx`: required `limit` prop; the counter under the field.
  - `src/features/courses/CoursesPage.tsx`, `CourseCard.tsx`, `TaskRow.tsx`: pass the limit
    (course name 50, task title 200).
  - `src/locales/{en,tr}/courses.json`: `counter` ("{{count}}/{{max}}").
  - `e2e/courses.spec.ts`: checks "4/50" for "  Math  " and "9/200" for "Chapter 1".
  - `docs/UI_UX.md` §5 (the "Text too long" row) and §2.3.
  - `docs/OPEN_QUESTIONS.md`: #85, drag-to-reorder, next version.
- New: this report and its prompt.

## 2. The counter

- Under every course-name and task-title field (add course, rename, add task, edit task),
  e.g. "13/50".
- Counts after trimming, like the Zod schema and the database CHECK, so "  Math  " shows 4.
- It is the field's description (`aria-describedby` through TextField's hint), not a live
  region, so a screen reader does not announce it on every key.
- Going over the limit is still refused by Zod on submit (error next to the field) and by
  the database.

## 3. Verification

- Typecheck, lint pass. Vitest 138/138. Playwright 13/13 (the counter checks included).
- Visual check: full-page screenshot in Turkish with sample data (temporary test, removed);
  the counters sit under the fields, and the one-line add forms keep the button next to the
  input.
