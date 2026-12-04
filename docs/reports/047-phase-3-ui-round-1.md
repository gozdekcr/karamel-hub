> Note: cannot_remove_creator → creator_protected (task 052, Q4).

# 047 — Phase 3 UI proposal, round 1

Date: 2026-12-03 · Prompts: `047-phase-3-ui-round-1.md`, decisions in
`048-rooms-database-plan.md` · **Status: Accepted** (task 048). No code, no packages.

## 0. Decisions (task 048)

| # | Decision | Recorded in |
| --- | --- | --- |
| U1 | Room data rows R1–R4 (name, limit, member count, creator role) join the visibility table | §1; UI_UX §2.6 |
| U2 | Room settings in a **dialog** | UI_UX §2.6 |
| U3 | Only **make a new link** (the old one stops at once); no "turn off invites" for now | UI_UX §2.6 |
| U4 | A member studying with the app closed shows **Studying** | UI_UX §2.6 |
| U5 | **Confirm** removing a member and leaving | UI_UX §2.6 |
| U6 | Delete room stays **without confirmation** (ADR-0014), placed last with its consequence | UI_UX §2.6 |
| U7 | Rooms order: Home by activity (studying, online, rest) then name; Rooms page by name | UI_UX §2.5, §2.6 |
| U8 | Chat times and day separators formatted with `Intl` in the **saved** timezone. **No new ADR:** formatting is display, not a day-boundary calculation (ADR-0036 is about values grouped by day) | UI_UX §2.6, note in §2.4/ADR-0036 context |
| U9 | Privacy note on the join screen | UI_UX §2.10 |
| U10 | Live summary on the room page, at most every 30 s, only when a count changes | UI_UX §2.6 |
| U11 | The chat log announces new messages from others; own messages not | UI_UX §2.6 |
| U12 | Chat: the latest 50 messages + **Load older** | UI_UX §2.6 |
| U13 | Join dates not shown | UI_UX §2.6 |
| U14 | Invite link **masked** with Show and Copy | UI_UX §2.6 |
| U15 | Routes `/rooms` and `/rooms/<room id>` | UI_UX §2.5, §2.6 |

§1–§5 below are the accepted proposal; §6 keeps the options as history.

Inputs: UI_UX.md §2.5, §2.6, §2.10, §3.1, §3.2, §4–§6; the Home mockup
(`docs/design/home-mockup.dc.html`, `.png`: the "Odalarım" card); the 046 report (§0
decisions, §2 visibility table); ADR-0014, ADR-0023, ADR-0038, ADR-0039; the existing
shared UI (`Card`, `Button`, `TextField`, `Dialog`, `Page`) and the Statistics page
(`RangeBar`).

Sketches are wireframes, not pixels: `[Button]`, `( )` a radio, `●` a filled status dot,
`○` a ring, `·` a separator. Colours and sizes follow UI_UX §6 (cards 26 px corners,
44 px targets, the contrast rules).

---

## 1. Visibility rows used on the screens

From the 046 report §2 (V1–V18) and four rows about **the room itself** (R1–R4), which are
not about a member and were not in that table. **R1–R4 are proposed additions** (U1).
Nothing outside these rows is shown.

| ID | Data | Who sees it | Mechanism |
| --- | --- | --- | --- |
| V1 | Member's username and display name | Current members | RLS on `profiles` |
| V2 | Former member's name → "Former member" | Nobody | Same policy |
| V3 | Online / offline | Members of this room | Presence, private channel `room:<id>` |
| V4 | Studying now + elapsed (running session start, its pauses) | Current roommates | RLS: active session only (K17) |
| V5 | Times of finished sessions | **Never** | No roommate policy |
| V6 | Member's minutes in this room (per day, total) and room shared time | Current members | SQL function (ADR-0039) |
| V7 | Former member's running session | **Never** | RLS |
| V8–V15 | Mode, course, task, goals, timezone, language, heartbeats, email, coins, cats, items, achievements, other rooms, personal totals, streak | **Never** | Self-only tables, no function |
| V16 | Membership in this room: joined/left, role | Room members (+ own rows, K6) | RLS on `room_memberships` |
| V17 | Chat messages, whole history | Current members | RLS on `room_messages` |
| V18 | Invite link | Current members | RLS on `rooms` |
| **R1** | Room name | Current members; the name alone for a valid invite token | RLS on `rooms`; `get_invite_room_name` |
| **R2** | Member limit | Current members | RLS on `rooms` |
| **R3** | Number of current members | Current members | Count of open rows in V16 |
| **R4** | Who holds the creator role | Current members | `rooms.creator_id` (RLS on `rooms`) |

The **viewer's own** data (their own timer, their own minutes) comes from their own rows
and is not a visibility question.

**Never shown, on purpose:** what anyone studies (V8), when a finished session happened
(V5), a member's join date (V16 is read for clipping, not shown; U13), anyone's personal
totals or streak (V15), which other rooms a member is in (V14), anything about a former
member except "Former member" and their minutes in the room's total.

---

## 2. Screens

### 2.1 Rooms page (`/rooms`) — the menu item "Rooms" stops being "coming soon"

```
Rooms                                                   [ + Create room ]
┌─────────────────────────────────┐ ┌─────────────────────────────────┐
│ Differential Equations    ›     │ │ Night Owls                ›     │
│ 3 of 5 online · 2 studying      │ │ 1 of 3 online · 1 studying      │
│ 5 / 10 members                  │ │ 3 / 4 members                   │
│ (E) Elif   ● Studying · 1 h 12m │ │ (D) Deniz  ● Studying · 48 min  │
│ (M) Mert   ● Studying · 24 min  │ │                                 │
│ (S) Selin  ○ Online             │ │                                 │
└─────────────────────────────────┘ └─────────────────────────────────┘
You are in 2 of 10 rooms.
```

- A card per room, two columns at 1280 px, one at 1024 px (container query, as the
  session history). The whole card title is a link to the room page.
- Member lines on the card: only members who are **studying or online** (studying
  first, then online; each group by display name, K4); at most 4, then "+2 more".
- Data: name (R1), online count (V3), studying count (V4), members/limit (R3, R2),
  display names (V1), status (V3, V4). The rooms counter "2 of 10" is the viewer's own
  memberships.
- **Empty:** a small Karamel, "You are not in a room yet", **Create room**, and "Friends
  can send you an invite link" (UI_UX §4).
- **Errors:** list failed to load → "Couldn't load your rooms" + **Retry**; Realtime down
  → the "Live updates paused" hint (UI_UX §5), statuses then show as of the last update.

### 2.2 Create room (dialog)

```
┌ Create a room ───────────────────────────────┐
│ Room name                                    │
│ [ Differential Equations              ]      │
│ 22/50                                        │
│ Member limit                                 │
│ [ 10 ]  (1–20)                               │
│ Anyone with the room's invite link can join  │
│ until the room is full.                      │
│                         [Cancel] [Create]    │
└──────────────────────────────────────────────┘
```

- Name 1–50 (trimmed counter, as course names), limit a number field 1–20 pre-filled 10
  (ADR-0038). Inline errors before sending; database codes after.
- On success: go to the new room page, focus on its heading; the invite link card is
  highlighted with "Share this link to invite friends".
- **Errors:** `room_limit_reached` → "You are already in 10 rooms. Leave one to create
  another" (form stays open); limit out of range → inline; other → the general message.

### 2.3 Joining by invite link (`/invite/<token>`)

The page first moves the token to session storage and removes it from the address bar
(K12). Then, following UI_UX §3.2:

```
Not signed in                       Signed in, token valid, not a member
┌──────────────────────────────┐    ┌──────────────────────────────────┐
│ You've been invited to a     │    │ Join the "Night Owls" room?      │
│ study room.                  │    │ Members will see when you are    │
│ Sign in or create an account │    │ online and studying, and how     │
│ to see the invitation.       │    │ long you study in this room —    │
│ [Sign in] [Create account]   │    │ never what you study.            │
└──────────────────────────────┘    │              [Cancel] [Join]     │
                                    └──────────────────────────────────┘
```

| State | Shown | Data |
| --- | --- | --- |
| Not signed in | Generic invitation, **no room name** (`get_invite_room_name` needs sign-in) | — |
| After sign-in / sign-up (+ first-login steps, UI_UX §3.1) | Back to the confirmation; the token comes from session storage | — |
| Valid, not a member | "Join the "<name>" room?" + what members will see (privacy note) | R1 |
| Already a member | Straight to the room page (UI_UX §3.2) | — |
| Wrong token, **regenerated (revoked) link**, deleted room | One message: "This invite link is invalid or no longer works. Ask a member for a new link." + **Go to Rooms** (F7: same text for all three) | — |
| Room full (on **Join**) | "This room is full. An owner can raise its limit." | — |
| Room limit (on **Join**) | "You are already in 10 rooms. Leave one to join another." | — |
| Network error | General message + **Try again** | — |

- **Cancel** clears the token and goes Home. The token is cleared after a join, after an
  "invalid" answer, and on sign-out.
- The privacy note is new text; it states only V3, V4, V6 (U9).

### 2.4 Room page (`/rooms/<room id>`)

```
‹ Rooms
Study Group                                  [Room settings]
4 of 5 online · 3 studying                   (live summary, §3)
┌ Members ─────────────────────┐ ┌ Chat ──────────────────────────────┐
│ (E) Elif  Owner · Creator    │ │ ─── Today ───                      │
│     ● Studying · 1 h 12 min  │ │ Elif  21:04                        │
│ (G) Gözde (you)  Owner       │ │ anyone up for one more hour?       │
│     ● Studying · 3 min       │ │ Former member  20:40               │
│ (M) Mert  Owner              │ │ good night!                        │
│     ● Studying · 24 min      │ │ You  21:06                         │
│ (S) Selin                    │ │ yes, starting now                  │
│     ○ Online                 │ │                    [↓ New messages]│
│ (D) Deniz                    │ │ ┌────────────────────────────────┐ │
│     Offline                  │ │ │ Write a message…               │ │
└──────────────────────────────┘ │ └────────────────────────────────┘ │
┌ Time in this room ───────────┐ │ 12/500        Enter sends ·        │
│ [Week] [Month]  ‹ Nov 23–29 ›│ │ Shift+Enter new line     [Send]    │
│ Room total        14 h 20 min│ └────────────────────────────────────┘
│ Studied together   3 h 05 min│
│  Elif      5 h 10 min        │ ┌ Invite link ───────────────────────┐
│  Gözde     4 h 00 min        │ │ Anyone with this link can join.    │
│  Deniz     0 h 50 min        │ │ [ …/invite/••••••••    ] [Copy]    │
│  Mert      3 h 30 min        │ └────────────────────────────────────┘
│  Selin     1 h 40 min        │
│  Former members 0 h 00 min   │
│ What do these mean? (i)      │
└──────────────────────────────┘
```

- **Members** (left, top): every current member including the viewer ("(you)"); order:
  studying, online, offline; inside each group by display name (K4). Role badges as text
  ("Owner", "Creator") — R4, V16. Status V3/V4. Initials avatar from V1 (decorative).
- **Status** (U4): "Studying · 1 h 12 min" (V4, whole minutes, updated once a minute),
  "Paused · 1 h 12 min" while the running session is paused (V4: pauses are visible; the
  word does not say whether it is a Pomodoro break, because the mode is V8), "Online" (V3),
  "Offline". A member who is studying with the app closed still shows **Studying** (the
  session row is the source, ADR-0006).
- **Time in this room** (left, bottom): Week / Month with ‹ › (K8, the Statistics
  `RangeBar`, moved to `shared/ui`); room total, "Studied together" (shared time), then a
  row per current member **ordered by display name, never by time** (K4), then one
  "Former members" row if it is not zero (V6, ADR-0039 item 5). Values include the live
  part (K9; shared time live only from sessions running now, K18). "What do these mean?"
  opens a short explanation: total counts everyone's time (3 people × 1 h = 3 h);
  "together" is time when at least two of you were studying at once (ADR-0005).
- **Chat** (right): §3.3. Authors: display name (V1), "You", or "Former member" (V2).
  Time of each message and day separators (U8).
- **Invite link** (right, bottom): masked by default with **Show** and **Copy** (V18;
  every member, ADR-0023); "Copied" as a polite status message.
- **Empty states:** chat "Say hello to the room" (UI_UX §4); time card in a range without
  study: zeros with the range label (UI_UX §4); a room where you are alone: the members
  card says "You're the only one here. Share the invite link to study together."
- **Errors / live changes** (UI_UX §5): room deleted while open → alert "This room no
  longer exists" and back to Rooms; removed or left on another device → "You are no longer
  a member of this room" and back to Rooms (learned through K6); a role lost while acting
  → "You no longer have permission for this" and the data refreshes; Realtime down →
  "Live updates paused"; chat send failed → the message stays in the field with "Couldn't
  send. Try again".

### 2.5 Room settings (U2: a dialog)

```
┌ Room settings — Study Group ────────────────────────────┐
│ Member limit                                             │
│ [ 6 ]  You can set 5–20 (the room has 5 members). [Save]│
│                                                          │
│ Invite link                                              │
│ Make a new link. The current link stops working at once. │
│ [Make a new link]                                        │
│                                                          │
│ Members                                                  │
│ Elif     Owner · Creator                                 │
│ Mert     Owner        [Remove owner role] [Remove]       │
│ Selin    Member       [Make owner]        [Remove]       │
│ Deniz    Member       [Make owner]        [Remove]       │
│ Gözde    Owner (you)  [Step down]                        │
│                                                          │
│ Creator role                (creator only)               │
│ Hand the creator role to: [ Mert ▾ ]  [Hand over]        │
│                                                          │
│ Delete room                 (creator only)               │
│ Deletes the room, its chat and statistics for everyone.  │
│ Nobody is notified. [Delete room]                        │
│ ─────────────────────────────────────────────────────── │
│ [Leave room]                                             │
└──────────────────────────────────────────────────────────┘
```

- What appears depends on the viewer's role (ADR-0014 permission table): members see only
  **Leave room** (and the limit read-only); owners see limit, link, member actions;
  the creator-role holder also sees **Creator role** and **Delete room**. The holder's row
  has no Remove / Remove owner role (protected).
- **Limit:** the lowest allowed value is the current member count (R3, ADR-0038); below
  it → inline "The room has 5 members" (`member_limit_below_count`).
- **Make a new link** = `regenerate_invite_link`; the old link is revoked at once (U3);
  afterwards "New link made. Share it again." and the invite card shows the new link.
- **Remove a member** → a confirmation dialog (U5): "Remove Selin from the room? They can
  rejoin only with an invite link." (#48 deferred: the text does not promise more.)
- **Hand over** → confirmation with the chosen name; afterwards the viewer stays an owner
  (ADR-0014).
- **Delete room** → **no confirmation** (ADR-0014, decided); placed last, separated, with
  the consequence written next to the button (U6).
- **Leave room:**
  - member or owner: confirmation "Leave Study Group? Your time stays in the room's total."
  - creator-role holder with others: a required choice "Who gets the creator role?" in the
    same dialog, then **Leave**.
  - the last member: warning "You are the last member. Leaving deletes the room." +
    **Leave and delete** (ADR-0014).
- **Errors:** every action can return "You no longer have permission for this" (role
  lost meanwhile) → the panel refreshes; target already left → "Selin is no longer in the
  room"; network → general message.

### 2.6 Home "My rooms" card (P3-09)

```
┌ My rooms ─────────────────────── All rooms › ┐
│ ┌ Differential Equations      3 of 5 online ┐│
│ │ (E) Elif   ● Studying · 1 h 12 min        ││
│ │ (M) Mert   ● Studying · 24 min            ││
│ │ (S) Selin  ○ Online                       ││
│ └───────────────────────────────────────────┘│
│ ┌ Night Owls                  1 of 3 online ┐│
│ │ (D) Deniz  ● Studying · 48 min            ││
│ └───────────────────────────────────────────┘│
└──────────────────────────────────────────────┘
```

- As the mockup: rooms with someone online or studying first (U7), at most 3 rooms and 3
  member lines each; the viewer is not listed in their own card lines. Room name links to
  the room. Data: R1, R3, V1, V3, V4.
- "N of M online" counts current members (R3) and online ones (V3).
- **Empty:** "You are not in a room yet" + **Create room** + the invite note (UI_UX §4).
- **Everyone offline:** the room line shows "Nobody online right now".
- **Errors:** card-level "Couldn't load your rooms" + Retry; the rest of Home is not
  affected (as other Home cards, `CardState`).

---

## 3. Accessibility

### 3.1 Live status without noise

- **No announcement per member change.** Statuses on the page update silently.
- One **live summary** per room page under the title: "3 of 5 online · 2 studying",
  `role="status"` (polite, atomic). It changes only when a count changes, at most once
  every **30 seconds** (changes in between are merged; U10). The Rooms page and Home have
  **no** live region.
- Elapsed times show **whole minutes**, are updated once a minute and are **not** in a
  live region (the personal timer's rule).
- Events that need the user (room deleted, removed, permission lost) use
  `role="alert"` once, then move focus to the page heading where the user lands.
- The member list is a list (`ul`), each item's accessible text in reading order:
  "Elif, owner, creator, studying for 1 hour 12 minutes".

### 3.2 Status without colour

- Each status has **text** and a **shape**: studying = filled dot `●` (green `#4F7A4B`,
  3.58–4.63:1) + "Studying · …" in the green text colour `#3F6A3C`; online = ring `○`
  in the accent `#A8642A` (≥ 3:1 on all backgrounds) + "Online"; offline = no mark +
  "Offline" in secondary text. The mockup's caramel-mid dot `#C9813F` for online fails
  3:1 and is replaced (contrast rule 5).
- Role badges are words, not icons only.
- Dots and rings are `aria-hidden`; the text carries the meaning.

### 3.3 Chat and the keyboard

- Messages are an ordered list inside a scroll region with `role="log"` and a name
  ("Room chat"); it is focusable (`tabindex="0"`) so the arrow keys and Page Up/Down
  scroll it.
- **New messages from others** are announced politely by the log; **own messages are
  not** (the user just sent them). When the user has scrolled up, the view does not jump;
  a **"↓ New messages"** button appears (it is a button, keyboard reachable) and the
  log still announces (U11).
- The field is a `textarea` with a visible label ("Message"), the counter "12/500" as its
  description (the counter rule of UI_UX §5); **Enter** sends, **Shift+Enter** adds a new
  line (the hint is visible text); **Send** button too. After sending, focus stays in the
  field. Over 500 characters → inline error, Send disabled.
- Tab order: members → time → chat log → message field → Send → invite link.
- Messages are plain text (X1); links are not made clickable.

### 3.4 Dialogs and focus

- All dialogs use `shared/ui/Dialog` (focus inside, Esc, focus back). Destructive
  confirmations start with focus on **Cancel** (as the session delete). The settings
  dialog starts on its title.

---

## 4. Error codes → messages (new i18n keys under `common:apiErrors` or `rooms`)

| Code (P3-02/03) | Where | Text (EN) |
| --- | --- | --- |
| `invite_invalid` (wrong token, regenerated link, deleted room) | Invite | This invite link is invalid or no longer works. Ask a member for a new link. |
| `room_full` | Invite | This room is full. An owner can raise its limit. |
| `room_limit_reached` | Invite, Create room | You are already in 10 rooms. Leave one to join or create another. |
| `member_limit_below_count` | Settings | The room has N members; the limit can't be lower. |
| `room_not_found` / `not_room_member` | Room page, any action | You are no longer a member of this room. / This room no longer exists. |
| `not_room_owner` / `not_room_creator` | Settings | You no longer have permission for this. |
| `cannot_remove_creator` | Settings | (not reachable from the UI; general message) |
| `new_creator_required` | Leave | Choose who gets the creator role. |
| `member_not_found` | Settings | <Name> is no longer in the room. |

The codes are proposals for P3-02/P3-03 and are fixed there.

---

## 5. What the round does not cover

Pixel layout and colours beyond §3.2 (round 2, with screenshots); the 1024 px layout
check; notifications; room avatars or colours; a timeline of who studied when (K7, only if
asked); a cooperative room goal (K5).

---

## 6. Open points (for the user)

**U1 — Room data rows R1–R4.** The visibility table covered members only. (a) **Add R1–R4**
(room name, limit, member count, creator role) to the table as above; (b) show less (e.g.
no member count). Recommend **(a)**: all four are already readable by members (RLS on
`rooms`, `room_memberships`) and needed for the limit rules.

**U2 — Where room settings live.** (a) **A dialog** from **Room settings** (the shared
`Dialog`); (b) a separate route `/rooms/<id>/settings`; (c) a collapsible section on the
room page. Recommend **(a)**: UI_UX calls it a panel on the room page (#73); a dialog keeps
the page calm and handles focus.

**U3 — "Revoke" the link.** ADR-0014 has only **regenerate** (old link stops at once).
(a) **Revoke = make a new link**; one button "Make a new link"; the new link is visible
only to members until someone shares it; (b) a separate "Turn off invites" state with no
working link (a nullable token or a flag: a new database decision, ADR-0014 / ADR-0023).
Recommend **(a)**: no schema change; for friends it covers the need.

**U4 — A member who is studying but has the app closed.** (a) **"Studying · 1 h 12 min"
regardless of presence** (the session row is the truth, ADR-0006); (b) "Studying" plus an
"away" note when offline; (c) only online members can show as studying. Recommend **(a)**:
simple and matches the Home mockup; a forgotten timer is the owner's matter (ADR-0007).

**U5 — Confirmation for removing a member and for leaving.** ADR-0014 rules out a
confirmation only for **deleting** a room. (a) **Confirm remove and leave**; (b) no
confirmations anywhere. Recommend **(a)**: both are hard to undo for the other person.

**U6 — Delete without confirmation (ADR-0014).** Decided; the proposal only places it last,
separated, with its consequence written next to it. (a) **Keep as decided**; (b) reopen
ADR-0014 for a confirmation (a new ADR). Recommend **(a)** unless the user wants (b).

**U7 — Order of rooms** on the Rooms page and Home. (a) **Rooms with someone studying,
then online, then the rest; then by name**; (b) by name only; (c) by the viewer's last
visit. Recommend **(a)** for Home, **(b)** for the Rooms page (stable positions).

**U8 — Chat times and day separators.** ADR-0036 keeps day values in SQL. (a) Messages
carry `created_at`; the page formats time and the day separator with `Intl` in the
**saved** timezone (display only, no arithmetic); (b) a SQL function returns local
date/time per message (live messages from Realtime would still need (a)). Recommend
**(a)**, recorded as a display exception to ADR-0036 in UI_UX (no new ADR, since no value
is calculated) — the user decides whether it needs an ADR.

**U9 — Privacy note on the join screen.** (a) **Show it** ("Members will see when you are
online and studying, and how long you study in this room — never what you study"); (b)
no note. Recommend **(a)**: it states the visibility rules before the user joins.

**U10 — Live summary interval.** (a) **30 s**, (b) 10 s, (c) no live summary at all (the
user reads the list when they want). Recommend **(a)**.

**U11 — Chat announcements.** (a) **The log announces new messages from others**
(standard chat behaviour); (b) a "Announce new messages" toggle on the room page, off by
default; (c) no announcements. Recommend **(a)**; add (b) in round 2 if it turns out noisy.

**U12 — Loading the chat history.** UI_UX: members see the whole history. (a) **The latest
50 messages, "Load older" for more** (the whole history stays reachable); (b) all at once.
Recommend **(a)**.

**U13 — Join dates.** (a) **Not shown** (not needed; the less shown the better); (b) "Joined
on …" in the member list. Recommend **(a)**.

**U14 — Invite link masked.** (a) **Masked with Show and Copy**, so it does not leak on a
shared screen or screenshot (SECURITY I4); (b) always visible. Recommend **(a)**.

**U15 — "Rooms" menu item and route for a room.** (a) **`/rooms` and `/rooms/<room id>`**;
the room id is not secret (ADR-0014 forbids it only in invite links) and RLS protects the
data. Recommend **(a)**.
