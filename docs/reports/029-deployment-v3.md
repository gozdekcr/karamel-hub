# 029 — Deployment for the friend group (P1-14), v3

Date: 2026-12-02 · Prompt: [029-deployment-v3.md](../prompts/029-deployment-v3.md)

## 1. Reported by the user

- Supabase **URL Configuration** done: Site URL and Redirect URL set to the deployed address.
- With sign-ups closed, a new sign-up in a private window was **refused**; the user's own
  sign-in worked.

## 2. Documents updated

- `DEPLOYMENT.md` "Current state": URL configuration done; sign-ups closed and the refusal
  checked.
- `SECURITY.md` §3.4: the sign-up item records the refusal check; it **stays open** until the
  friends have signed up in their window (ADR-0035) and the refusal is checked again (the
  user's decision).
- `CURRENT_STATE.md`: the same in the status line.

## 3. Not verified by Claude

- Reported by the user; Claude did not open the deployed app or the dashboard.
