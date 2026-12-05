# 059 — Verify the work after network drops

The internet dropped a few times while you were working. Verify that no work was left
half-done: list the changed files with git status and git diff --stat; compare with
before2.sha whether any change is left over from the mutations; check one by one that every
file you planned exists (migration, roomSettings, ConfirmDialog, the dialogs, the tests, the
documents, reports/058); run all test suites (test:db, test, test:integration, test:e2e,
test:e2e:preview) once more in their final state. Complete anything missing. Do not commit;
present a short report.
