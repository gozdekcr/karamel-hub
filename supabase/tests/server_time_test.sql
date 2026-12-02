-- P1-12 server_time (ADR-0003; DATABASE.md §5.1; SECURITY.md F2, F3).
-- The function the timer UI uses to measure its clock offset. Runs in a transaction that is
-- rolled back.
begin;
select plan(7);

select has_function('public', 'server_time', array[]::text[], 'server_time exists');
select function_returns('public', 'server_time', array[]::text[], 'timestamp with time zone',
  'server_time returns a timestamptz');
select ok(
  (select not p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'public.server_time()'::regprocedure),
  'server_time is security invoker with an empty search_path (F2)');
select ok(has_function_privilege('authenticated', 'public.server_time()', 'execute'),
  'authenticated can execute server_time');
select ok(not has_function_privilege('anon', 'public.server_time()', 'execute'),
  'anon cannot execute server_time (F3)');

-- The clock at the call, not the start of the transaction (now() is fixed inside it).
select pg_sleep(0.05);
select ok(public.server_time() > now(), 'server_time is the current clock, not now()');
select ok(abs(extract(epoch from (public.server_time() - clock_timestamp()))) < 1,
  'server_time matches clock_timestamp()');

select * from finish();
rollback;
