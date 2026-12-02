# 039 — P2-08 General error helper

Date: 2026-12-03

(Translated to English from the user's Turkish prompt.)

> Start P2-08: the general error helper (as planned in ROADMAP).
> - New migration: create private.raise_api_error; switch every function that calls
>   raise_timer_error to the new name with create or replace (the bodies exactly the same
>   apart from the name); then drop raise_timer_error. Do not touch the old migrations.
> - First list which functions are affected and explain how you will verify that the
>   grants, security definer and search_path settings are kept, then write.
> - pgTAP: raise_timer_error no longer exists; no function body calls it (checked through
>   pg_proc); EXECUTE on raise_api_error is revoked from PUBLIC/anon/authenticated; the error
>   codes and P0001 are the same. All existing tests must pass unchanged.
> - Apply locally only. Update the docs (DATABASE, ROADMAP, CURRENT_STATE).
> - Edit tool, explain before important commands. Do not commit, present the report.
