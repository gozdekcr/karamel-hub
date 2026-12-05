# UI/UX design

Last updated: 2026-12-02 (tasks 028, 028-v2: settings, Home greeting; tasks 027, 027-v2: timer card and strip; task 021: menu names, references, tokens) · **Status: decided (tasks 010 – 010-v3)**

This is a design document; it contains no code. Layout, screens, flows and visual
direction were **accepted by the user in tasks 010 – 010-v3** (former OPEN_QUESTIONS
#67–#75).

General rules from earlier decisions, valid on every screen:

- **Desktop browser only** (CURRENT_STATE "Platform").
- **No hardcoded text:** every label is an i18n key, TR + EN; user content (names,
  courses, messages) is not translated (ADR-0010). Dates, numbers and durations use `Intl`
  for the current locale. The greeting "Hello, <name>!" is one key with the name as a
  parameter.
- **Rooms show only time data**, never courses or tasks (ADR-0006). **Never a sum across
  rooms** (ADR-0005).
- **Gamification data is private:** coins, cats and items are shown only to their owner
  (DATABASE.md #55).
- Server data is loaded with TanStack Query (ADR-0009); Zod validates input (ADR-0015).

## Contents

1. [Layout](#1-layout)
2. [Screens](#2-screens)
3. [Flows](#3-flows)
4. [Empty states](#4-empty-states)
5. [Error states](#5-error-states)
6. [Visual direction](#6-visual-direction)

---

## 1. Layout

Decided (task 010):

```
┌─────────────┬──────────────────────────────────────────────────────┐
│  [Karamel,  │  ▶ Studying · 00:42:15                 [ Stop ]       │ ← timer strip
│   dressed]  ├──────────────────────────────────────────────────────┤   (only while
│             │                                                      │    a session runs)
│  Home       │                                                      │
│  Courses    │                 page content                         │
│  Statistics │                                                      │
│  Rooms      │                                                      │
│  Karamel    │                                                      │
│  Achievements                                                      │
│  Settings   │                                                      │
└─────────────┴──────────────────────────────────────────────────────┘
```

- **Menu items** (task 021, names from the mockup in [design/](design/)): Home, Courses and
  tasks, Statistics, Rooms, Karamel and shop, Achievements, Settings; sign-out at the bottom.
  Pages not built yet show "This page is coming soon" until their task.
- **Left menu, fixed.** Above the menu: the user's Karamel wearing their equipped items,
  drawn with the automatic placement rules
  ([assets README](assets/README.md#automatic-placement), ADR-0028). Clicking it opens the
  Karamel screen.
- **Timer strip** at the top of every page while a session is active: mode, elapsed time
  and a **Stop** button. Elapsed time = server now − `started_at` − pauses (ADR-0003); it
  is the same in every tab. While paused or on a Pomodoro break, the strip shows
  "Paused" or "Break" with the remaining break time (#68). The strip is **not shown on
  Home**, where the timer card already shows the same thing (#74).
  - **Decided (tasks 027, 027-v2; P1-12):** the strip shows the mode, the state (Studying /
    Paused / "Break · 4:35 left" / "Break over"), the study time so far and **Stop**; a green
    dot while studying. **On a Pomodoro break it also has Continue**, so the next work phase
    can start from any page.
- Minimum supported window width: **1024 px** (#74).

---

## 2. Screens

Each screen: purpose · components · data shown. Data sources refer to
[DATABASE.md](DATABASE.md).

### 2.1 Sign-in / Sign-up

- **Purpose:** create an account or sign in (Supabase Auth, ADR-0001).
- **Components:** email and password fields; at sign-up also the username with a live
  availability check (ADR-0033); switch between sign-in and sign-up; language switch
  (TR/EN) before sign-in.
- **Data:** none before sign-in. Email confirmation is off for the friend-group stage
  (ADR-0027), so sign-up goes straight to the first-login flow (§3.1).
- If the user arrived from an invite link, the token is kept until sign-in finishes
  (§3.2).

### 2.2 Home

- **Purpose:** start studying quickly and see today at a glance.
- **Layout** (decided, task 010-v2):

```
┌──────────────┬─────────────────────────────────────────────────────────┐
│ ┌──────────┐ │  Hello, <name>!                       [🪙 coins] [🔥 streak] │
│ │ Karamel  │ │ ┌───────────────────────────────────┐ ┌─────────────────┐ │
│ │ (dressed)│ │ │ Timer card (#8E5222 background)   │ │ Goal rings:     │ │
│ └──────────┘ │ │ 2 columns wide                    │ │ daily · weekly  │ │
│  Home        │ │                                   │ │ · streak        │ │
│  Courses     │ └───────────────────────────────────┘ └─────────────────┘ │
│  Statistics  │ ┌───────────────┐ ┌───────────────┐ ┌───────────────────┐ │
│  Rooms       │ │ My rooms      │ │ Today's tasks │ │ Monthly study     │ │
│  Karamel     │ │               │ │               │ │ calendar          │ │
│  Achievements│ └───────────────┘ └───────────────┘ └───────────────────┘ │
│  Settings    │ ┌──────────────────────────────────────────────────────┐ │
│              │ │ Achievements strip (full width)                       │ │
└──────────────┴─────────────────────────────────────────────────────────┘
```

- **Components:**
  - **Left menu** with the dressed Karamel card at the top (§1).
  - **Greeting** "Hello, <name>!" (display name from `profiles`) with **coin** and
    **streak** badges. The greeting is built (task 028-v2): "Merhaba, <display name>!" /
    "Hello, <display name>!", "Merhaba!" / "Hello!" until the profile is loaded; the badges
    come with their tasks.
  - **Row 1:** the **timer card**, two columns wide, on a **dark caramel background `#8E5222`** (§6.2 rules): mode
    choice (Pomodoro / free), optional course and task, Start; while running: elapsed time,
    phase (Pomodoro work/break), Pause/Resume, Stop. Next to it, the **goal rings**: daily
    goal, weekly goal and streak.
    - **Streak ring:** fills with today's study time toward the 25 minutes that count the
      day; the number in the middle is the current streak (#70). The ring fills live
      (running session included), but the number comes from the database and counts
      finished sessions only, so it changes when the session ends; once today passes
      25 minutes the ring shows a **✓** (task 033-v2, K3; P2-05).
  - **Row 2:**
    - **My rooms** — each room with who is online (Presence) and who is studying (active
      session, ADR-0006). No time totals here, so no sum across rooms is shown.
    - **Today's tasks** — open (not done) tasks plus tasks completed today; tasks have no
      due date in the first version (#67).
    - **Monthly study calendar** — days coloured in **4 tones by study minutes**, **today
      framed** (a small custom grid, ADR-0015). Personal only. Tones and ranges: §6.2.
  - **Row 3:** a full-width **achievements strip** — earned achievements, latest first,
    and the next ones to earn.
  - **Cards of later phases are not shown** until their phase (task 033-v2, K5): no "coming
    soon" placeholders. In Phase 2 Home has the greeting with the streak badge, the timer
    card, the goal rings, Today's tasks and the study calendar; My rooms comes in Phase 3,
    the coin badge and the achievements strip in Phase 4. The grid is arranged for the
    cards that exist.
- **Home cards, decided (tasks 038, 038-v2; P2-05):**
  - **Grid (Phase 2):** row 1 the timer card (two columns) and **Goals** (one column);
    row 2 **Today's tasks** (one column) and the **study calendar** (two columns, so its
    days reach 44 px: one column is about 150–235 px wide at 1024–1280 px). The streak
    badge sits on the right of the greeting.
  - **Grid (Phase 3, task 062, Q1 (c)):** row 3 **My rooms** across all three columns, below
    Today's tasks and the calendar (the mockup's place would need the calendar back in one
    column, against task 038-v2).
  - **My rooms (P3-09, task 062; plan Q1–Q9 accepted in 062-v2; report 047 §2.6):** up to
    **3 rooms side by side**, each a light inner block: the name (link to the room), the live
    summary "N of M online · K studying" (counts include the viewer, as the room page), and up
    to **3 lines** of **others who are studying or online** (studying first, then by name; the
    viewer is never listed; Q2 (a), Q3 (a)); more → "+N more"; nobody → "Nobody online right
    now". Rooms where someone else studies come first, then where someone else is online, then
    the rest, each by name (Q9 (a); never by time, K4). **"All rooms"** in the header and
    "+N more rooms" under the blocks (Q8 (a)). **Empty:** "You are not in a room yet." with
    **Create room**, which opens the same dialog as on the Rooms page (Q7 (a)), and the invite
    note. **Before Presence has synced** the summary reads "N members · K studying" and only
    running sessions show a status (Q5 (a)); when a room's channel drops, the last state stays
    with one "Live updates paused…" note. Status by text and shape, as on the room page;
    durations in whole minutes, redrawn twice a minute, wrapping after "·" only. No live
    region (U10). Errors: "Your rooms could not be loaded." + Try again, inside the card.
  - **Goals:** one light row per ring (as in the mockup): daily, weekly, streak. The rings
    are decorative (`aria-hidden`); each row's text carries the value ("Daily goal ·
    45 min / 1 h 30 min"), so a screen reader reads it as text. Ring colours: accent
    `#A8642A` (daily, weekly) and pink `#B5525E` (streak), both ≥ 3:1 on the row. Without a
    goal the row shows "No goal" and a link to Settings **instead of a ring**. The streak
    row: the ring fills toward 25 minutes today (live), the middle shows the current streak
    and a **✓** once today counts; the text reads "3 days · today 12/25 min" or "3 days ·
    today counts ✓". In a narrow Goals card (windows about 1100 px and below) the ring sits
    above its text (container query).
  - **Streak badge:** a light pink pill: "14-day streak · longest 20 days" / "14 günlük
    seri · en uzun 20 gün". **At 0 it encourages** instead of showing a zero: "Study 25 min
    today to start a streak" / "Bugün 25 dk çalış, seriyi başlat", plus "longest N days"
    when the longest streak is above 0.
  - **Today's tasks:** open tasks (oldest first), then the tasks done today (in the
    user's timezone, from `get_today`); **tasks of archived courses are not shown**. A task
    is checked here (same write as on the Courses page). At most **6** tasks; more →
    "+N more tasks" / "+N görev daha", a link to Courses and tasks. "Add" links there too.
  - **Study calendar:** the month of today, Monday first. The heading (month name) links
    to `/statistics?view=month`. Each day: its number on the neutral cell (never on a tone,
    contrast rule 5) and **1–4 dots** in its tone's colour under it (no study: none), so the
    step does not depend on colour; legend "Less ● ●● ●●● ●●●● More". Today has a frame in
    the text colour; future days are plain. **One Tab stop**: the arrow keys move between
    days (Home/End: first/last day of the month); every day has a label ("Wednesday,
    December 3: 1 h 20 min", "…: no study", "(today)"), shown as a tooltip on hover and
    focus.
  - **Live part and midnight:** today's minutes add the running session's part with the
    server clock (as on Statistics), redrawn every 30 s. At `day_ends_at` (plus 1 s) Home
    and Statistics fetch `['stats']` and the clock offset again; a day that is still over
    waits a minute, never loops.
- **Timer card, decided (tasks 027, 027-v2; P1-12)** (minimal Home: only this card for now, two
  columns wide in the three-column grid):
  - **Before a session:** Pomodoro / Free toggle (Pomodoro chosen first), the clock at
    25:00 or 0:00 with one explaining line (plus "Ready for your first session?" for a user
    who has never had a session, §4), **Course** and **Task** pickers (active courses;
    open tasks of active courses and tasks without a course; with a course chosen only its
    tasks; choosing a task of a course chooses that course too), **Start**. After Stop the
    next session is prepared like the one that just ended (mode, course, task).
  - **Free:** the clock counts study time up; "Studying" / "Paused"; **Pause** / **Resume**,
    **Stop**.
  - **Pomodoro, work:** the clock counts the 25 minutes down; "Focus · round N", how much of
    the 25 minutes has passed and "Studied this session: X min"; only **Stop** (no manual
    pause).
  - **Pomodoro, break:** the clock counts the 5 minutes down; "Break · round N"; after
    5 minutes "The break is over. Ready for the next 25 minutes?"; **Continue** (possible
    before the 5 minutes are over too) and **Stop**.
  - **Stop** during a break that is due but not stored yet (the moment the 25 minutes end)
    ends the session at the phase end, so the time after it is not study time.
  - After Stop: "Session saved: X min of study." (the summary card with coins is P4-09).
  - The phase name is announced to screen readers when it changes, not every second.
- **Data:** active session and pauses; today's and this week's study minutes; goals from
  `user_settings`; streak and balance from database functions (ADR-0024); rooms,
  memberships, Presence; tasks; `user_achievements`.

### 2.3 Courses and tasks

- **Purpose:** manage the user's own courses and tasks (#49; owner-only).
- **Components:** course list (add, rename, archive); tasks per course and tasks without a
  course (add, edit, mark done).
- **Data:** `courses`, `tasks`. Archived courses are hidden from pickers but stay in
  statistics.
- **Decided in task 023 (P1-08):**
  - A card per active course (oldest first) and a card "Tasks without a course"; each card
    has its tasks and a one-line "New task" form. A "New course" card is at the top.
  - Course names are unique without regard to case, archived courses included (task 022):
    a taken name is reported before sending; the database refuses it too.
  - **Archive:** a collapsed "Archive (n)" section at the bottom with **Restore**. An
    archived course's tasks are hidden with it.
  - **Done tasks** stay in the list, checked, struck through and moved below the open ones
    (most recently done last); unchecking reopens them. Marking done shows at once
    (optimistic update) and is undone if saving fails.
  - **Edit task:** title and course (active courses or "No course").
  - Every course-name and task-title field shows a character counter (§5, task 023-v2).
  - **Delete:** a task can be deleted after a confirmation in the page (no browser
    dialog); a course cannot be deleted, only archived.

### 2.4 Statistics

- **Purpose:** see progress; fix the session history.
- **Components:**
  - **Weekly / monthly charts** (hand-written SVG, ADR-0037): study time per day; per course
    (joins the private `session_details`, ADR-0016).
  - **Goal progress:** days and weeks that met the current goal (ADR-0025: past days use
    the current goal).
  - **Session history:** list of sessions with start, end, study time, mode, course/task.
    Actions: **edit** start/end, **add a session manually**, **delete** a session
    (ADR-0007, #52).
- **Data:** the user's own sessions, pauses and details. Values grouped by day (and
  per-course totals of a range) come from SQL functions (ADR-0036, DATABASE.md §5.7);
  the session list reads the sessions; drawing and "goal met" are TypeScript.
- Editing rules shown in the form: end not in the future (#57), no overlap with another
  session (ADR-0011), pauses clipped to the new range (#51). Coins are recalculated; the
  form shows the coin difference after saving (from the function result) — from Phase 4;
  Phase 2 edits have no coins.
- **Decided in task 033-v2:**
  - **Day values come from the database** (ADR-0036): per-day minutes for charts
    and goal progress are read from SQL; the screen only draws them.
  - **Two rounds for the screen (P2-04, K6):** round 1 proposes the screen (ranges and
    navigation, chart types, sessions without a course, archived courses); code follows
    in round 2 after the user accepts it.
  - **Manual session (K7):** no mode choice; the session is saved as `free` and marked
    manual.
  - **Course and task (K8):** the history form can change a finished session's course and
    task too (same pickers as the timer card, archived courses not offered).
  - **Timezone (K9):** times in the form are entered and shown in the **saved timezone**
    (Settings); when the browser's timezone differs, the form says which timezone it uses.
- **Decided in task 037-v2 (P2-04 round 1, report `reports/037-statistics-screen.md`):**
  - **Layout** (three-column grid): range bar; four summary tiles; the daily chart (two
    columns) beside the per-course list; the session history card under them, full width,
    from P2-07 (not shown before, K5; built in task 044).
- **Decided in task 044-v2 (P2-07, card E — session history; report `reports/044-session-history.md`):**
  - **List:** the **finished** sessions that touch the selected range (a session crossing
    midnight into the range is listed), newest first, **20 per page** with **Show more**.
    The active session is never listed (it is edited by stopping it first). Each row: day,
    start–end in the saved timezone ("(+1 day)" when the end is on a later day), study
    time (duration − pauses), course · task ("No course"; archived courses labelled),
    mode (Pomodoro / Free), an **Added manually** mark, **Edit** and **Delete** buttons
    whose accessible names include the session's day and times.
  - **Form** (one dialog for add and edit): start and end (`datetime-local`), course and task
    pickers (active courses and open tasks, plus the session's current ones even if archived
    or done; choosing a task sets its course; changing the course clears a task of another
    course). The form checks only "both given" and "end after start" itself; the future,
    overlaps and times that do not exist come back from the database as codes (§5). On an
    error the form stays open with the message; on success it closes and the statistics
    refresh. The edit form says that pauses outside the new times are removed (#51).
  - **K8 is one save:** times and course/task are saved together (`edit_session_local`,
    DATABASE.md §5.2); if one check fails, nothing changes.
  - **K9:** the form names the saved timezone; when the browser's differs it says so in
    bold with the browser's zone. Times are converted in SQL (ADR-0036).
  - **Daylight saving:** a time that does not exist gives "invalid local time"; a time
    that exists twice is read as its first occurrence, and an end that would then be at or
    before the start as its second (DATABASE.md §5.2).
  - **Delete:** a confirmation dialog with the session's day, times and study time; focus
    starts on **Cancel**.
  - **Dialogs** (`shared/ui/Dialog`): native modal `<dialog>`, title as its name, Esc closes,
    focus goes back to the button that opened it.
  - **Empty state:** the chart's empty state gets **Add a session manually** (D7).
  - **Narrow card** (1024 px windows): Edit and Delete move under the row (container query).
  - **D1 Range:** Week / Month switch, ‹ › arrows, a "This week" / "This month" button.
    Weeks Monday–Sunday (ADR-0022), months by calendar. "›" disabled on the current range;
    "‹" not limited (an empty range shows zeros). The range is kept in the URL
    (`/statistics?view=week&from=YYYY-MM-DD`), validated with Zod.
  - **Summary tiles:** total; daily average (**D9**: the total ÷ the days of the range that
    have started up to today, today included; a past range divides by all its days); daily
    goal met on N of the days; weekly goal (week view: total / goal; month view: met in N
    weeks, **D8**: the full Monday–Sunday weeks touching the month). No goal: "No goal" and
    a link to Settings.
  - **Daily chart** (ADR-0037): one bar per day, a dashed labelled goal line, a ✓ under the
    days that met the daily goal; month view labels every Monday. The SVG is hidden from
    screen readers; **"Show as table"** (44 px, `aria-expanded`) switches the card to a
    table (day, time, daily goal met).
  - **D2 Per course:** a plain HTML list of horizontal bars, one colour, largest first,
    the time as text; the bar is decoration. **D3** "No course" is one row, always last.
    **D4** archived courses stay in their place, labelled "(archived)". Not presented as
    parts that add up exactly (rounded per course, ADR-0036).
  - **D5 Running session:** today's bar and the session's course include its live part
    (same calculation as the Home rings).
  - **D11 Goal tiles and the current day/week (task 037-v4):** today and the current week
    have not ended, so in "met on Y of X days" and "met in N of M weeks" they count only
    once their goal is met (in both numbers); not met yet, they are left out entirely, like
    "today is not missed until it ends" (streak). Future days and weeks never count. The
    daily average stays as D9. In the table, today below the goal reads "Not over yet".
  - **Built in task 037-v4:** the range text sits between ‹ and ›; a ghost "This week /
    This month" button appears only off the current range. The chart's y axis ends at a
    round step above the tallest bar and the goal (15/30-min steps for small values, hours
    above, at most four steps); week view labels weekdays, month view the first day and
    every Monday; today's bar is the darker caramel `#7E4818`. A bad URL falls back to the
    current week.
  - **Fixes of task 037-v5:** the y axis starts at a plain "0". The weekly goal tile has a
    second line for the week shown (in the month view: the current week, only while the
    month is the current one): "4 h 36 min left" / "4 sa 36 dk kaldı" while the current
    week is below the goal, "✓ met" / "✓ tuttu" once met, "not met" / "tutmadı" for a past
    week below it. Turkish counters read "1/3 günde tuttu" and "1/4 haftada tuttu";
    English is unchanged ("met on 1 of 3 days").
  - **Colour and contrast:** bars in the accent `#A8642A` (3.88:1 on the card, graphics
    rule); axis and value text `#6B4F3C`; nothing depends on colour alone.

### 2.5 Rooms

- **Purpose:** see the user's rooms, create a room.
- **Components:** room cards (name, members online, who is studying); **Create room**
  (name 1–50 characters, member limit 1–20 with 10 pre-filled, #53, ADR-0012, ADR-0038;
  at most 10 rooms per user, error "You are already in 10 rooms"). Joining is by invite link only
  (§3.2); there is no room search.
- **Data:** `rooms`, `room_memberships`, Presence, active sessions.
- **Decided in task 048 (UI round 1, report `reports/047-phase-3-ui-round-1.md` §2.1,
  §2.2, §2.6):** route `/rooms` (U15); a card per room with name, "N of M online · K
  studying", members / limit, and up to 4 member lines (studying, then online; each by
  display name); rooms ordered **by name** on this page, **by activity** (studying, online,
  rest) then name on the Home "My rooms" card (U7); Create room is a dialog (name, limit
  1–20 pre-filled 10); after creating, the new room page opens with the invite link
  highlighted. No live region on this page or on Home (U10).
- **Built in task 055 (P3-06; plan S1–S7 accepted in 055-v2):** a card shows the name, "N of
  M members" and up to 4 members by display name ("+N more"). **Online and studying come with
  Presence in P3-09** (S3 (a)). The list follows the user's own memberships live (removed,
  room deleted, joined in another tab); other members' changes show on refocus or reload (S4
  (a); **updated in task 063, accepted:** the room channels' membership events refetch the
  rooms list, so other members joining, leaving or changing role show live on Home and the
  Rooms page, with no new channel). Leaving is in the settings dialog of P3-08 (S5 (a)). The room page of P3-06 is the
  smallest one (S2 (a)): name, member count, the invite link card and the members with role
  badges; right after creating, the invite card has an accent ring and Copy has the focus.
  P3-07 adds live status, time and chat.
- **Built in task 062 (P3-09, Q4 (a)):** under the name, the live summary "N of M online · K
  studying" (before Presence has synced: "N members · K studying"), then "N of M members";
  up to 4 lines of **every member**, the viewer included as "(you)", studying first, then
  online, then offline, each by name, with the same status line as Home ("Online"/"Offline"
  only after the sync); "+N more". The rooms stay ordered by name. The data is shared with
  Home (one query for all roommates' running sessions, Presence of the app-wide room
  channels; Q6 (a)).

### 2.6 Room page

- **Purpose:** study together: who is here, how much the room studies, chat.
- **Components:**
  - **Members and live status:** online/offline (Presence), studying + elapsed time
    (active session), role badges (owner, creator role). Former members are not listed by
    name (ADR-0014).
  - **Time:** per-member time in this room, **room total** and **room shared time**
    (ADR-0005), for a **Week / Month** range with ‹ ›, days in the **viewer's** saved
    timezone (task 046-v2, K8). Values come from SQL; the running sessions' live part is
    added in the page (ADR-0039, K7, K9; live shared time only from sessions running now, K18). Labels explain the difference between
    total and shared time (ADR-0005 consequence). **No ordered ranking** (task 046-v2,
    K4): members are listed studying, online, offline, each group by display name (task 048). No timeline of who studied
    when; if wanted, it is discussed in the room page's UI round (K7).
  - **Chat:** the room's whole history (#54; also messages from before the user joined —
    deliberate, task 048-v2), newest at the bottom, **1–500 characters**
    (task 046-v2, K11; was 1,000 in #53). Messages are plain text (SECURITY.md X1). No
    editing or deleting.
  - **Invite link:** visible and copyable by every member (ADR-0023); **Regenerate** for
    owners (ADR-0014).
  - **Room actions** (ADR-0041): leave; for owners: rename the room, remove a member, make
    or remove an owner, change the member limit; for the creator-role holder: hand over the role, delete
    the room. They live in a **"Room settings" panel** on the room page; **Leave** is at
    the bottom of the panel (#73).
- **Data:** room, memberships, `profiles` of current members, roommates' **running** sessions and
  pauses (time-only, ADR-0016), chat (Realtime), Presence (private channel, ADR-0017).
- Leaving as the last member shows a warning that the room will be deleted (ADR-0041).
  Deleting the room **asks for a confirmation** and notifies nobody (ADR-0041, task 058-v3;
  ADR-0014 and U6 had no confirmation).
- **Decided in task 048 (UI round 1, report `reports/047-phase-3-ui-round-1.md` §2.4, §2.5,
  §3; every value shown maps to a row of its visibility table, rows V1–V18 and R1–R4, U1):**
  - Route `/rooms/<room id>` (U15; the room id is not a secret, RLS protects the data).
  - **Members:** every current member, the viewer marked "(you)"; groups studying →
    online → offline, each by display name (no ranking, K4). Status text **"Studying · 1 h
    12 min"** (whole minutes, updated once a minute), **"Paused · …"** while the running
    session is paused (never "break": that would reveal the mode), "Online", "Offline". A
    member studying with the app closed still shows **Studying** (U4). Role badges as
    words ("Owner", "Creator"). Join dates are not shown (U13).
  - **Time card:** total, "Studied together", one row per current member **by display
    name**, one "Former members" row if not zero; "What do these mean?" explains total vs
    together.
  - **Deliberate (task 054-v2):** a new member also sees the room's time from before they
    joined, consistent with the chat history (task 048-v2). Only minutes, never who studied
    when (K7). The longest range is **42 days** (a 6-week calendar grid; a month view plus
    the overflowing weeks, if needed; DATABASE §5.8).
  - **Chat:** the latest **50** messages, **Load older** for more (U12); authors by display
    name, "You" or "Former member". **Times and day separators are formatted with `Intl`
    in the saved timezone (U8). This is display, not a day-boundary calculation:** no value
    is grouped or counted by day in TS, so ADR-0036 (day values from SQL) is not affected
    and no new ADR is needed. The same distinction holds for any other displayed time.
  - **Invite link card:** **masked** with **Show** and **Copy** (U14); "Copied" as a polite
    status.
  - **Room settings is a dialog** (U2), its sections depend on the role (ADR-0014): limit
    (lowest = current member count), **Make a new link** — the old link stops at once;
    there is no "turn off invites" state (U3) — member actions, creator role, delete
    room (last, separated, consequence written next to it; **with a confirmation since
    ADR-0041**, which replaced U6),
    **Leave room** at the bottom. **Removing a member and leaving ask for confirmation**
    (U5); the creator-role holder chooses a successor in the leave dialog; the last member
    sees "Leaving deletes the room".
  - **Accessibility:** one live summary under the title ("4 of 5 online · 3 studying",
    `role="status"`), changed only when a count changes and **at most every 30 s** (U10);
    no announcement per member; elapsed times not live. Room deleted / removed / permission
    lost → one `role="alert"`, then focus on the heading where the user lands. Status by
    **text and shape** (filled dot studying, ring online in the accent `#A8642A`, no mark
    offline; the mockup's `#C9813F` dot is not used). Chat: `role="log"`, focusable scroll
    region; **new messages from others are announced, own messages are not** (U11); a
    **"↓ New messages"** button when scrolled up; `textarea` with label, counter "N/500" as
    its description, **Enter** sends, **Shift+Enter** new line, focus stays in the field.
    Destructive confirmations start on **Cancel**.
- **Built in task 057 (P3-07; plan Q1–Q9 accepted in 057-v2):**
  - **"Online" means the app is open anywhere**, not only this page (Q1 (a)): the room
    channels are opened for the whole signed-in app. Layout: members and time on the left,
    chat and the invite card on the right; one column below 1180 px wide. "N of M members"
    next to the Members title; a note when the user is alone ("Share the invite link…").
  - **Status marks:** filled green dot "Studying · …", green ring "Paused · …", accent ring
    "Online", no mark "Offline". Elapsed minutes use the server clock, redrawn every 30 s.
  - **Time card:** the Week / Month bar is the Statistics page's range bar, moved to
    `shared/ui/RangeBar` (Q5 (a)); the range is in the address (`?view=…&from=…`).
  - **Chat:** "Former member" is any author who is not a current member of **this** room
    (Q3 (a)). A day separator "Today" or the weekday and date. Over 500 characters: an alert
    under the field and Send disabled. The log's own announcements are off; a separate
    hidden status region speaks only others' new messages (Q6 (a)).
- **Built in task 058 (P3-08; plan Q1–Q9 accepted in 058-v2, ADR-0041 in 058-v3):**
  - **"Room settings"** button next to the page title for every member (Q6 (a)); the dialog
    starts on its title, Esc or **Close** closes it. Sections by role
    (`domain/rooms/roomPermissions`): **Room name** (owners, Q1 (a)), **Member limit**
    (owners edit; members read "Up to N members (now M)"; Q9 (a) a number field, the lowest
    value is the member count), **Invite link** (owners), **Members** (owners: "Make owner",
    "Remove owner role", "Remove"; never on the creator-role holder; their own row has "Step
    down", or for the holder "To step down to member, hand over the creator role first."),
    **Creator role** (holder: choose a member, Hand over), **Delete room** (holder), and
    **Leave room** at the bottom, separated.
  - **Confirmations** (start on Cancel): remove (names the member, says the link is
    renewed), step down (Q5 (a)), hand over, delete (ADR-0041), leave. Making or un-making
    an owner has none. The leave dialog: a required successor for the holder with others;
    "You are the last member. Leaving deletes the room." with **Leave and delete**.
  - **Live (Q7 (a)):** the room data refetches on membership events, so the controls follow
    a role change while the dialog is open; when the focused control disappears, focus goes
    to the dialog title. A success message is a polite status in the dialog; a failure an
    alert ("You no longer have permission for this." etc., report 047 §4).
  - **After leaving or deleting (Q8 (a)):** the Rooms page opens with one focused message,
    "You left X." or "X was deleted.". A renamed room reaches the other members on their
    next refetch (`rooms` is not published).
  - **Removal and leaving seen live (resolved in task 058):** task 057-v3 accepted that the
    **other** members' pages learned of a removal only on refetch. ADR-0041 keeps a closed
    membership readable by the room's members for 1 minute, so the room channel's UPDATE
    event now reaches them and their page updates without a reload (leaving too).

### 2.7 Karamel (dressing + shop)

- **Purpose:** dress Karamel and buy items — one screen.
- **Components:**
  - **Left:** Karamel, large, with the equipped items, drawn by the automatic placement
    rules (assets README, ADR-0028), with headroom above the cat for tall hats.
  - **Right:** items grouped by slot (head, neck; the eyes slot is empty in the first
    version, ADR-0028). Each item shows its image, name and state.
  - **Owned item:** a click puts it on (one item per slot; it replaces the current item in
    that slot). **Clicking the worn item again takes it off** (#72).
  - **Item not owned:** a click shows a **preview** on Karamel (not saved) and a button
    **"Buy (price)"**.
  - **Not enough coins:** the button is disabled and shows **"You need to study X more
    minutes"**, with X = 2 × (price − balance), because studying earns 1 coin per
    2 minutes (ADR-0021). This also covers a negative balance (no buying while negative,
    ADR-0021). X is a lower bound: coins are rounded down per session.
  - Balance at the top.
- **Data:** `items` (with placement columns), `cats` (landmarks), `user_items`,
  `cat_equipment`, balance. Buying calls `buy_item`; equipping writes `cat_equipment`
  (DATABASE.md §4, §5.4).

### 2.8 Achievements

- **Purpose:** see earned and not-yet-earned achievements.
- **Components:** the five achievements (ADR-0021) with name, condition and coins; earned
  ones with their date. **Not-yet-earned ones show their condition and progress** (e.g.
  "12 / 25 min") (#72).
- **Data:** `achievements` catalog, `user_achievements`.

### 2.9 Settings

- **Purpose:** personal settings.
- **Components:** username (3–20 characters, `a-z 0-9 _ .`, no dot at the start or end, no
  two dots in a row, availability check; ADR-0033);
  display name (1–30 characters, #53); daily goal and weekly goal in
  minutes, each optional and clearable (ADR-0025); language (TR/EN); timezone.
- **Data:** `profiles`, `user_settings`. Account deletion is not shown: it is a later
  phase (CURRENT_STATE).
- **Goals (task 033-v2, K4; P2-03):** each goal is entered as **hours + minutes** and saved
  as minutes; daily at most 24 h (1,440 min), weekly at most 168 h (10,080 min), at least
  1 minute when set; clearing a goal removes it.
- **Decided (task 036-v2; P2-03):** a fourth card **Goals** under the others: a group per
  goal (Daily goal, Weekly goal) with an **Hours** and a **Minutes** field, the limit under
  each group ("At most 24 hours. Leave both fields empty for no goal."), the note above and
  one "Save goals" button. Both fields empty clears the goal; one empty field counts as 0.
  Whole numbers only; minutes 0–59 (refused, not carried into hours); each goal shows its
  own error under its group. After a save the fields show the stored value. No separate
  Clear button. The weekly goal may be smaller than the daily one.
- A note next to the goals: changing a goal changes how past days look (ADR-0025). A note
  next to the timezone: past days are re-evaluated with the new timezone (#56).
- **Decided (tasks 028, 028-v2; P1-13), without the goals (P2-03):**
  - Three cards: **Profile** (username and display name, one "Save profile" button),
    **Language** (Türkçe / English buttons, saved at once on click) and **Timezone** (a
    picker of the browser's IANA names plus the saved one, "Save timezone", the note above).
  - Username: the sign-up rules and texts, a live availability check; the user's own name
    shows "This is your current username". Display name: counter "13/30" counted after
    trimming. Errors under the field; "… saved." after a save.
  - **Language after sign-in:** the language saved in `user_settings` wins over the
    browser's (set at sign-up from the browser, CURRENT_STATE "Timezone and language"); the
    whole app switches as soon as the database has the new value.

### 2.10 Invite confirmation

- **Purpose:** confirm joining a room from a link.
- **Components:** "Join the <room> room?" with **Join** and **Cancel**.
- **Data:** the room name for a valid token. Reading the name before joining needs a
  function that returns only the name for a valid token (non-members cannot read `rooms`,
  DATABASE.md §4), so the name comes from `get_invite_room_name` (DATABASE.md §5.5,
  #73).
- **Decided in task 048 (report `reports/047-phase-3-ui-round-1.md` §2.3):** not signed
  in → a generic invitation **without the room name** (the name needs a signed-in call),
  with Sign in / Create account; the confirmation adds a **privacy note**: "Members will
  see when you are online and studying, and how long you study in this room — never what
  you study" (U9). A wrong token, a regenerated link and a deleted room give **one**
  message (F7); full room and the 10-room limit have their own messages on **Join**.
  Cancel clears the stored token and goes Home.

---

## 3. Flows

### 3.1 First login (decided)

```mermaid
flowchart TD
    A[Sign-up] --> B[Choose display name<br/>pre-filled with the username]
    B --> C[Meet Karamel<br/>starter cat, granted at sign-up]
    C --> D{Daily goal?}
    D -- Set a goal --> E[Save daily goal]
    D -- Skip --> F[Home]
    E --> F
    A -. came from an invite link .-> G[Invite confirmation §3.2]
```

- Timezone and language are taken from the browser at sign-up (#56); they can be changed
  in Settings.
- If the user came from an invite link, the invite confirmation follows the first-login
  steps (#73).

### 3.2 Joining by link (decided)

```mermaid
flowchart TD
    L[Open invite link] --> S{Signed in?}
    S -- No --> A[Sign in / Sign up<br/>token kept]
    A --> T
    S -- Yes --> T{Token valid?}
    T -- No --> E1[Message: link invalid or expired]
    T -- Yes --> M{Already a member?}
    M -- Yes --> R[Room page]
    M -- No --> C["Join the &lt;room&gt; room?"]
    C -- Cancel --> H[Home]
    C -- Join --> F{Room full?}
    F -- Yes --> E2[Message: room is full]
    F -- No --> R
```

- A wrong token and a deleted room give the same message (SECURITY.md F7).
- The link is **`/invite/<token>`**. The page reads the token into session storage (so it
  survives sign-in, sign-up and the first-login steps) and **removes it from the address
  bar** at once — brought forward from 🚀 to P3-06 (task 046-v2, K12; ADR-0027 item 6).
- "Already a member" goes straight to the room (Claude's addition; no join is needed).
- **Built in task 055 (P3-06; S1, S6, S7 accepted in 055-v2):**
  - `/invite/<token>` is outside the route guards, so the token never reaches the guards'
    `from` state. A well-formed token goes into session storage (`{ token, savedAt }`), and
    the address bar becomes `/invite` by replacing the history entry. A malformed token is not
    stored.
  - A signed-out user lands on **Sign in**; while an invite is pending, sign-in and sign-up
    say "You have a room invite. Sign in or create an account to join the room." (S1 (a)).
    After either, the user goes to `/invite`, also after switching from sign-in to sign-up.
  - The pending invite **expires after 1 hour** (S7 (a)) and is removed on **every outcome**
    (joined, Cancel, already a member, any error; S6 (a)) and on sign-out. It ends with the
    tab; another tab does not see it.
  - Session storage was compared with the URL (visible in the address bar and in history),
    router state (lost when switching to sign-up) and local storage (kept without end and
    shared by every tab and the next user of the computer): K12 stays. Script on the page can
    read session storage, as it can read the stored sign-in session; the CSP limits scripts
    to the app's own.
  - 🚀 When email confirmation is turned on (ADR-0027 item 1), the confirmation link opens a
    new tab without the invite: the user opens the invite link again.

### 3.3 Study session (decided)

```mermaid
flowchart TD
    M[Choose mode: Pomodoro / Free] --> O[Optional: course and task]
    O --> S[Start]
    S --> P{Mode}
    P -- Free --> W[Studying<br/>Pause / Resume]
    P -- Pomodoro --> W25[Work 25 min]
    W25 --> N1[Browser notification]
    N1 --> B5["Break 5 min<br/>stored as a pause (#50)"]
    B5 --> N2[Browser notification]
    N2 --> C5[User clicks Continue]
    C5 --> W25
    W --> X[Stop]
    W25 --> X
    B5 --> X
    X --> Sum[Summary card:<br/>study time, coins earned]
    Sum --> Ach{New achievement?}
    Ach -- Yes --> Cel[Celebration]
    Ach -- No --> Done[Back to the page]
    Cel --> Done
```

- **Pomodoro is fixed at 25 minutes of work and 5 minutes of break** (decided). Breaks are
  pauses, so they earn nothing (#50). There is **no manual pause in Pomodoro**; the only
  pause is the automatic break (task 025-v2). Stop is always possible.
- **Phase changes (#68):** the break **starts automatically at 25:00** and is recorded as a
  pause starting at that exact time, even if the page was closed. The next work phase
  starts **only when the user clicks "Continue"**, so an absent user is not credited with
  study time; the pause simply lasts until then.
- **Decided (tasks 027, 027-v2; P1-12):** the break is stored by the app layout on every page (not
  only on Home): when the work phase is over and no break is stored, the client calls
  `pause_session` with the exact phase end; if the page was closed, this happens as soon as
  the app is open again. Phase changes are in the page only (timer card and strip);
  notifications and the tab title are P5-02. **Continue** (on the timer card and the strip)
  can be pressed before the 5 minutes are over.
- **Notifications (#69):** permission is asked when the user starts their **first
  Pomodoro**. If it is denied, phase changes are shown only in the page (tab title and
  timer card). Notifications work only while the app is open in a tab (no PWA)
  **[not verified]**.
- The summary card shows the study time and the coins from `end_session` (ADR-0021); a
  celebration appears for each achievement granted by the reward check (DATABASE.md §5.3).
  Achievements granted to roommates are not shown to the current user.

### 3.4 Forgotten timer (decided)

```mermaid
flowchart TD
    O[User opens the app] --> A{Active session?}
    A -- No --> H[Normal page]
    A -- Yes --> G{"Gap since last heartbeat<br/>larger than threshold (#1)?"}
    G -- No --> H
    G -- Yes --> Q["Shall we end the session there?<br/>(at the last heartbeat)"]
    Q -- Yes --> E[end_session at last heartbeat<br/>→ summary card]
    Q -- No, keep it --> H
```

- The app only **suggests**; nothing changes without the user's choice (ADR-0007). The
  gap threshold is still open (OPEN_QUESTIONS #1).

---

## 4. Empty states

| Where | When | What is shown |
| --- | --- | --- |
| Home — timer card | No session yet (never had one) | The normal Start card; a short line inviting the first session: "Ready for your first session? Choose a mode and press Start." (task 027-v2) |
| Home — study calendar | No sessions at all | The empty grid with a line like "Your study days will appear here" |
| Home — rings | No goal set | Daily/weekly rows show "No goal" and a link to Settings instead of a ring (goals are optional, ADR-0025; task 038-v2) |
| Home — streak badge | Streak 0 | "Study 25 min today to start a streak", plus the longest streak if above 0 (task 038-v2) |
| Home — My rooms | No rooms | "You are not in a room yet" with **Create room** and a note that friends can send an invite link |
| Home — Today's tasks | No open tasks and none completed today (#67) | "No tasks for today" with a link to Courses and tasks |
| Home — Achievements strip | None earned | The first achievement to aim for ("First step": a 25-minute session) |
| Statistics | No sessions at all | Tiles at 0 min, the chart with empty axes, a small Karamel and "Start your first session" with **Go to Home**; the course list says "Your courses will appear here". **Add a session manually** (opens the form, task 044). A range without study but with sessions elsewhere shows zeros only |
| Rooms | No rooms | Same as Home — My rooms, larger |
| Room page — chat | No messages | "Say hello to the room" |
| Room page — time | Nobody studied in the range | Zeros with the range label; no empty chart |
| Courses and tasks | Nothing yet | **Add course** and **Add task** |
| Karamel | No items owned | Karamel without items; the items list shows prices and how many minutes are needed |
| Achievements | None earned | All five shown as not yet earned |

Empty states use a small Karamel illustration where it fits (art from `public/art/`).

---

## 5. Error states

Errors come from database functions as codes mapped to i18n keys (ADR-0010, DATABASE.md
§5). The UI never shows raw database messages.

| Situation | Where | What is shown |
| --- | --- | --- |
| Overlapping session (`session_overlap`, ADR-0011, task 042-v2) | Edit / manual session form | "This time overlaps another session"; the form stays open |
| End time in the future (#57) | Edit / manual session form | "The end time cannot be in the future" |
| Start after end, or a time missing | Edit / manual session form | Inline field error before saving (`domain/sessions/history.ts` `checkTimes`) |
| A local time that does not exist (clocks go forward, `invalid_local_time`) | Edit / manual session form | "This time does not exist on that day because the clocks changed"; the form stays open (task 044) |
| Task of another course (`task_course_mismatch`); course or task gone (`course_not_found`, `task_not_found`); session gone or now active (`session_not_found`, `session_active`) | Edit / manual session form, delete dialog | A message per code (i18n `common:apiErrors`, task 044); other codes: "Something went wrong. Please try again." |
| Session already active (another tab or device) | Start | "A session is already running"; the app shows that session |
| Invalid or expired invite link | Invite flow | "This link is invalid or expired" (same for a deleted room, SECURITY.md F7) |
| Room full (ADR-0012) | Invite flow | "This room is full" |
| Room limit reached (`room_limit_reached`, ADR-0038) | Invite flow, Create room | "You are already in 10 rooms. Leave one to join another" |
| Limit below the member count (`member_limit_below_count`, ADR-0038) | Room settings | Inline error; the field shows the lowest allowed value (the current member count) |
| Not enough coins / negative balance | Karamel | Disabled Buy button with "You need to study X more minutes" (not an error dialog) |
| Text too long (#53) | Name, room name, chat; course name, task title (task 023-v2) | Inline counter and error before sending (Zod); the database refuses it too. The counter ("12/50") is under the field, counts after trimming like the database, and is the field's description, not a live region |
| Not allowed (e.g. a member tries an owner action after losing the role) | Room page | "You no longer have permission for this"; the page refreshes the room data |
| Room deleted while open | Room page | "This room no longer exists"; back to Rooms (ADR-0014) |
| Removed from a room while on its page | Room page | "You are no longer a member of this room"; back to Rooms |
| No connection / request failed | Anywhere | A small banner "Connection lost, retrying"; actions that failed can be retried; the running timer keeps showing time (it is computed from `started_at`) |
| Live updates disconnected (Realtime) | Room page, Home | A small "Live updates paused" hint; data is refreshed when the connection returns |
| Supabase project paused (free plan, ADR-0001) | Anywhere | A general "Service unavailable" page; the project owner must resume it from the dashboard |
| Notification permission denied | Pomodoro | Phase changes are shown in the page only (#69) |

---

## 6. Visual direction

**Visual reference:** [design/home-mockup.dc.html](design/home-mockup.dc.html) (the Home
mockup's source; layout, sizes, palette) and a full-page screenshot of it
([design/home-mockup.png](design/home-mockup.png)). Where the mockup differs from this
section (Fredoka headings, `#A8642A` for links and behind normal-size text), this section
wins ([design/README.md](design/README.md), task 021).

**In code:** every colour, type size, radius and spacing value of this section is a CSS
variable in `src/shared/ui/tokens.css`; components use only the variables (P1-06). The
contrast rules below are tested on those values by `src/shared/ui/contrast.test.ts`
(task 021-v2): the allowed pairs pass, and the pairs the rules forbid are checked to fail.

### 6.1 Decided (task 010)

- **Reference style:** pastel, low-contrast, cards with large rounded corners, ring
  charts, a personal greeting.
- **Colours from Karamel:** cream background, caramel orange accent, soft brown text,
  small pink accents.
- **Art:** cat and item images from `public/art/`; items placed by the rules in the
  [assets README](assets/README.md#automatic-placement).

### 6.2 Colour palette (decided, task 010-v2)

Approved by the user on a mockup.

| Role | Hex |
| --- | --- |
| Outer background (around the app) | `#EFE3D3` |
| App background | `#FBF6EF` |
| Card | `#F4E9DC` |
| Inactive / empty area (empty rings, empty calendar days) | `#EAD8C3` |
| Accent (caramel) | `#A8642A` |
| Accent dark / hover | `#8E5222`, `#7E4818` |
| Caramel mid | `#C9813F` |
| Caramel light | `#E9B27A` |
| Text | `#4A3426` |
| Secondary text | `#7A5E4B`, `#6B4F3C` |
| Text on accent | `#FFF8F0` |
| Pink accent | `#B5525E` |
| Light pink | `#F6DDE0` |
| "Studying" green | dot `#4F7A4B`, text `#3F6A3C` |

#### Study calendar tones (decided, task 010-v3)

| Study time that day | Colour |
| --- | --- |
| None | `#EAD8C3` (inactive) |
| 1–29 min | `#E9B27A` |
| 30–59 min | `#C9813F` |
| 60–119 min | `#A8642A` |
| ≥ 120 min | `#7E4818` |

Today has a frame. The exact minutes of each day are shown in a **tooltip**, because the
lighter tones do not reach 3:1 against the background.

#### Contrast check

WCAG 2 contrast ratios, calculated with the relative-luminance formula (a script, not a
browser tool). Normal text needs **4.5:1**; large text (about 24 px, or 18.7 px bold) and
non-text graphics (rings, icons, dots) need **3:1**.

| Text colour | On app `#FBF6EF` | On card `#F4E9DC` | On outer `#EFE3D3` | On inactive `#EAD8C3` | On light pink `#F6DDE0` |
| --- | --- | --- | --- | --- | --- |
| Text `#4A3426` | 10.79 | 9.69 | 9.17 | 8.35 | 9.02 |
| Secondary `#6B4F3C` | 6.95 | 6.24 | 5.91 | 5.38 | 5.82 |
| Secondary `#7A5E4B` | 5.53 | 4.97 | 4.70 | **4.28** | 4.63 |
| Accent `#A8642A` | **4.32** | **3.88** | **3.67** | **3.34** | **3.61** |
| Accent dark `#8E5222` | 5.78 | 5.19 | 4.91 | **4.47** | 4.83 |
| Accent dark `#7E4818` | 6.91 | 6.20 | 5.87 | 5.34 | 5.78 |
| Caramel mid `#C9813F` | **2.92** | **2.62** | **2.48** | **2.26** | **2.44** |
| Pink `#B5525E` | 4.51 | **4.05** | **3.83** | **3.49** | **3.77** |
| Green text `#3F6A3C` | 5.85 | 5.25 | 4.97 | 4.53 | 4.89 |

| Text on a coloured background | Ratio |
| --- | --- |
| `#FFF8F0` on accent `#A8642A` (timer card, buttons) | **4.41** |
| `#FFF8F0` on `#8E5222` | 5.90 |
| `#FFF8F0` on `#7E4818` | 7.05 |
| `#FFF8F0` on pink `#B5525E` | 4.60 |
| `#FFF8F0` on caramel mid `#C9813F` | **2.98** |
| `#FFF8F0` on caramel light `#E9B27A` | **1.79** |
| Text `#4A3426` on caramel light `#E9B27A` | 6.14 |
| Text `#4A3426` on caramel mid `#C9813F` | **3.70** |

**Below 4.5:1 for normal text** (bold in the tables):

1. **`#FFF8F0` on the accent `#A8642A` = 4.41** — the timer card and primary buttons. Fine
   for the large timer digits (≥ 3:1), slightly too low for normal-size button labels and
   small text on the timer card.
2. **Accent `#A8642A` as text** on every background (3.34–4.32) — e.g. links or coloured
   labels at normal size.
3. **Pink `#B5525E` as text** on every background except the app background (4.51 there).
4. **Secondary `#7A5E4B` on the inactive colour `#EAD8C3` = 4.28.**
5. **Accent dark `#8E5222` on the inactive colour `#EAD8C3` = 4.47.**
6. **Caramel mid `#C9813F`** as text anywhere (2.26–2.92), and **`#FFF8F0` on `#C9813F`
   or `#E9B27A`**, and **`#4A3426` on `#C9813F` = 3.70**.

Non-text graphics (3:1): the accent `#A8642A` passes on all backgrounds (3.34–4.32), the
studying dot `#4F7A4B` passes (3.58–4.63). **Caramel mid `#C9813F` (2.26–2.92) and caramel
light `#E9B27A` fail 3:1** against the backgrounds, so if they carry meaning (a ring
segment, a calendar tone), the value must also be readable another way (a number or a
tooltip).

#### Contrast rules (decided, task 010-v3)

1. Where **normal-size text** sits on an accent background (**timer card, buttons**), the
   background is **`#8E5222`** (`#FFF8F0` on it: 5.90:1). Hover uses `#7E4818` (7.05:1).
2. **Links** are **`#7E4818`** (5.34–6.91:1 on all backgrounds).
3. The **accent `#A8642A`** and the **pink `#B5525E`** are used as text **only at large
   sizes** (about 24 px, or 18.7 px bold), where 3:1 is enough.
4. **Secondary text on the inactive area `#EAD8C3`** is **`#6B4F3C`** (5.38:1).
5. **Caramel mid and light** are never used for text or as a background for text; as
   graphics they carry no meaning on their own (calendar minutes are in the tooltip).
6. **Errors:** the **pink accent `#B5525E` plus an icon**, so the error is not shown by
   colour alone; at normal text size the message itself is in the text colour `#4A3426`,
   next to the pink icon.
7. **Form fields (task 021-v3):** a text field has the panel's background, so its border is
   what identifies it and needs **3:1** (WCAG 1.4.11). The border is the secondary brown
   **`#7A5E4B`** (5.53:1 on the app background `#FBF6EF`); hover `#4A3426` (10.79:1). A
   **focused** field gets the accent **`#A8642A`** border (4.32:1) inside the focus ring
   `#7E4818`, so it differs from a resting field in colour and shape. An invalid field keeps
   the pink border (4.51:1). The inactive colour `#EAD8C3` (1.29:1) is not used as a field
   border.

### 6.3 Font (decided, task 010-v2; changed in task 013-v2)

- **One font everywhere: Nunito**, **self-hosted** (no third-party font service).
- **Headings:** weights **700–800**. **Body:** weights 400–800.
- **Timer digits:** Nunito too. Its digits all have the same width (600 units) at every
  weight, so the timer does not jump; no `tnum` feature is needed (checked in P1-01).
- **Turkish characters** (ç ğ ı İ ö ş ü and capitals): all present in Nunito (checked in
  P1-01 on the Google Fonts file, version 3.602).
- Fredoka (the earlier heading font) was removed: it has no ğ Ğ İ ş Ş (task 013,
  OPEN_QUESTIONS #80, #81).

### 6.4 Sizes (decided, task 010-v2)

- Large card corner radius **26 px**; inner elements **14–18 px**.
- Clickable areas at least **44 px**.

### 6.5 Motion and focus (decided, task 010-v3)

- Animations (celebrations, transitions) follow the browser's **"reduce motion"** setting.
- **Keyboard focus is always visible** on every control.
