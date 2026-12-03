(The first part closes task 051, the Supabase CLI update; the second part starts task 052,
the P3-03 plan round.)

Postpone the update for now: in the ROADMAP mark P3-00 as "postponed: the download got
stuck on the network; to be retried on another network with --fetch-timeout".
Since node_modules was reinstalled, verify the environment: run test:db, test,
test:integration and test:e2e. Check whether the allowScripts warning (esbuild, workerd)
existed before and whether it affects build/deploy (npm run build and check:bundle). If
there is a problem, tell me before fixing it.
Then the P3-03 plan round, do not write code: role functions (give/take ownership, creator
handover, removing a member, changing the member limit), according to ADR-0014, ADR-0038,
K2, K6, U5 and the 046 threat list. For each function: input, output, permission, error
codes, order of checks, locks; the removed member's access being cut at once and the
interaction with the creator rule (deferred trigger); pgTAP and integration test plan.
Present the plan. Do not commit.
