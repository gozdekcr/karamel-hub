# 022 — Courses and tasks: database (P1-07)

Date: 2026-12-01 · Prompt: [`../prompts/022-courses-and-tasks-database.md`](../prompts/022-courses-and-tasks-database.md)

## 1. Files

- New:
  - `supabase/migrations/20261201192145_courses_and_tasks.sql`
  - `supabase/tests/courses_and_tasks_test.sql` (52 pgTAP tests)
  - `docs/prompts/022-courses-and-tasks-database.md`, this report
- Changed:
  - `docs/DATABASE.md`: §1.3 limits and the composite foreign key; §3 constraints.
  - `docs/CURRENT_STATE.md`: status line; "Courses and tasks" row with the limits.

## 2. Tables

| Table | Holds |
| --- | --- |
| `courses` | `id`, `user_id`, `name` (1–50, trimmed), `archived_at` (set = hidden from pickers), `created_at` |
| `tasks` | `id`, `user_id`, `course_id` (optional), `title` (1–200, trimmed), `done_at` (set = done), `created_at` |

- **Unique course names:** unique index on `(user_id, lower(name))`; archived courses
  included (user's answer).
- **A task's course is the same user's:** the foreign key is `(course_id, user_id)` →
  `courses(id, user_id)`. A foreign key ignores RLS, so a plain `course_id → courses.id`
  would accept another user's course id.
- **Deleting a course** keeps its tasks: `on delete set null (course_id)` clears only
  `course_id` (PostgreSQL 15+ column list; the project runs 17).
- **Deleting the user** removes their courses and tasks (`on delete cascade`, ADR-0026).
- **Trimming:** a `before insert or update` trigger per table (`private.courses_before_write`,
  `private.tasks_before_write`); the length CHECKs then refuse an empty or too long value.

## 3. RLS and grants (DATABASE.md §4: self / self / self / self)

- Each table has four policies (select, insert, update, delete), all for `authenticated` and
  all `user_id = (select auth.uid())`. No roommate policy (#49, ADR-0006).
- Column grants:
  - insert: `user_id, name, archived_at` / `user_id, course_id, title, done_at`;
  - update: `name, archived_at` / `course_id, title, done_at`;
  - `id`, `created_at` are set by the database; `user_id` cannot be changed.
- `anon` gets nothing.

## 4. Tests (`npm run test:db`: 144/144 pass, 3 files)

`courses_and_tasks_test.sql`, 52 tests:

- Structure: columns, RLS on, every policy for `authenticated` and self-only, no `anon`
  rights.
- Own rows: add, read, rename, archive, mark done, delete; trimming.
- Limits: spaces-only name, 50/51 and 200/201 characters (Turkish letters at the limit).
- Unique names: another case of an archived course's name is refused (insert and rename);
  the same name for another user is accepted.
- Another user's rows: not readable; insert for them refused (`42501`); update and delete
  affect 0 rows.
- Foreign keys: a task in another user's course (insert and move) and in a missing course
  are refused (`23503`); deleting a course keeps the task with `course_id` cleared.
- Columns: `user_id`, `created_at` and `id` cannot be set or changed (`42501`).
- `anon`: cannot read or insert.
- Account deletion removes the user's rows only.

**Mutation check:** in one rolled-back transaction, the composite FK was replaced by a plain
`course_id → courses.id`; exactly the two "another user's course" tests failed.

## 5. Not done

- Not pushed to the hosted project (steps in the chat).
- No screen (P1-08).
- SECURITY.md §3.2 checkboxes are not ticked: the line lists other tables that do not
  exist yet.

## 6. Known limitation

`lower()` uses the database collation (`en_US.UTF-8`): `I` → `i`, and `İ` → `i̇` (i plus a
combining dot). So "İngilizce" and "ingilizce" count as different names, while "Ingilizce"
and "ingilizce" count as the same. Turkish-aware comparison would need an ICU collation.
