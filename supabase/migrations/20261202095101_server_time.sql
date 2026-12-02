-- P1-12 Server time for the timer UI (ADR-0003; DATABASE.md §5.1, §7: "the client corrects
-- its clock with the server time"; src/domain/timer/clock.ts).
--
-- The browser's clock can be minutes off, while started_at and the pauses are server times.
-- The client calls this function, notes when it sent the request and when the answer came,
-- and takes the server time to belong to the middle of the round trip (like NTP). The HTTP
-- Date header is not usable for this: it has whole seconds only, and a browser cannot read
-- it on a cross-origin response unless the API exposes it.
--
-- clock_timestamp(), not now(): now() is the start of the transaction, clock_timestamp() the
-- moment the function runs, which is closer to the middle of the round trip.
--
-- Security (SECURITY.md F1–F3): returns no data, so it needs no auth.uid() check and stays
-- security invoker; EXECUTE for authenticated only (the timer is shown only when signed in).
create function public.server_time()
returns timestamptz
language sql
volatile
set search_path = ''
as $$
  select pg_catalog.clock_timestamp();
$$;

comment on function public.server_time() is
  'Server clock for the timer UI (ADR-0003): the client measures its clock offset with it.';

grant execute on function public.server_time() to authenticated;
