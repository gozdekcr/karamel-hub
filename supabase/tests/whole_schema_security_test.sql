-- Whole-schema security checks (SECURITY.md §3.1, task 045): every security definer function
-- in public and private has search_path = '' (F2); anon has no privilege on any table, view or
-- sequence there (R11), and can execute no function but public.is_username_available (F3,
-- ADR-0033); authenticated can execute only the K15 RLS helpers in private (task 048). They
-- cover every later object automatically. Probe objects show that each check really finds a
-- violation. Everything is rolled back.
begin;
select plan(15);

-- F2: security definer functions whose search_path is not exactly empty. `set search_path =
-- ''` is stored in pg_proc.proconfig as `search_path=""`.
create temporary view definer_without_empty_search_path as
  select p.oid::regprocedure::text as name
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private')
    and p.prosecdef
    and not coalesce(p.proconfig @> array['search_path=""'], false);

-- R11: tables, views, materialized views, foreign tables and sequences that anon can use in
-- any way, through table or column privileges.
create temporary view relations_open_to_anon as
  select c.oid::regclass::text as name
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private')
    and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
    and (
      has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate, references, trigger')
      or has_any_column_privilege('anon', c.oid, 'select, insert, update, references')
      or (c.relkind = 'S' and has_sequence_privilege('anon', c.oid, 'usage, select, update'))
    );

-- F3: functions anon can execute.
create temporary view functions_anon_can_execute as
  select p.oid::regprocedure::text as name
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private')
    and has_function_privilege('anon', p.oid, 'execute');

-- K15: private functions authenticated can execute.
create temporary view private_functions_authenticated_can_execute as
  select p.oid::regprocedure::text as name
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private'
    and has_function_privilege('authenticated', p.oid, 'execute');

-- The current schema ----------------------------------------------------------------------
select ok(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef) > 0,
  'there are security definer functions to check');
select is_empty('select name from definer_without_empty_search_path',
  'every security definer function in public and private has search_path = ''''');
select ok(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r') > 0,
  'there are tables to check');
select is_empty('select name from relations_open_to_anon',
  'anon has no privilege on any table, view or sequence in public or private');
select results_eq('select name from functions_anon_can_execute',
  $$values ('is_username_available(text)')$$,
  'anon can execute only public.is_username_available');
-- K15 (task 046-v2, P3-01 in task 048): authenticated can execute exactly these RLS helpers in
-- private, which policies call; every other private function stays closed.
select set_eq('select name from private_functions_authenticated_can_execute',
  array['private.is_room_member(uuid)', 'private.shares_room_with(uuid)', 'private.is_room_topic_member()'],
  'authenticated can execute only the K15 RLS helpers in private');
select is_empty($$
  select p.oid::regprocedure::text from pg_proc p
  where p.oid in ('private.is_room_member(uuid)'::regprocedure, 'private.shares_room_with(uuid)'::regprocedure)
    and not (p.prosecdef and p.provolatile = 's' and p.pronargs = 1
      and p.proconfig @> array['search_path=""'])
$$, 'the K15 helpers are security definer, stable, with one argument and an empty search_path');
-- P3-04 (task 053): the Realtime topic helper takes no argument (the caller is auth.uid(), the
-- room comes from realtime.topic()) and returns only a boolean.
select is_empty($$
  select p.oid::regprocedure::text from pg_proc p
  where p.oid = 'private.is_room_topic_member()'::regprocedure
    and not (p.provolatile = 's' and p.pronargs = 0 and p.prorettype = 'boolean'::regtype
      and p.proconfig @> array['search_path=""'])
$$, 'the Realtime topic helper is stable, takes no argument, returns a boolean, empty search_path');

-- The checks really find violations -------------------------------------------------------
create function public._probe_no_path() returns int language sql security definer as 'select 1';
create function private._probe_public_path() returns int language sql security definer
  set search_path = public as 'select 1';
create function public._probe_invoker() returns int language sql as 'select 1';
create function public._probe_empty_path() returns int language sql security definer
  set search_path = '' as 'select 1';
select set_eq('select name from definer_without_empty_search_path',
  array['_probe_no_path()', 'private._probe_public_path()'],
  'the search_path check reports a definer without search_path and one with a non-empty one, not an invoker or an empty one');

create table public._probe_table (id int);
create sequence public._probe_seq;
create view public._probe_view with (security_invoker = true) as select 1 as one;
grant select on public._probe_view to anon;
select is((select array_agg(name) from relations_open_to_anon), array['_probe_view'],
  'the anon check reports a view granted to anon');
revoke select on public._probe_view from anon;
grant update (id) on public._probe_table to anon;
select is((select array_agg(name) from relations_open_to_anon), array['_probe_table'],
  'the anon check reports a column privilege');
revoke update (id) on public._probe_table from anon;
grant usage on sequence public._probe_seq to anon;
select is((select array_agg(name) from relations_open_to_anon), array['_probe_seq'],
  'the anon check reports a sequence');
revoke usage on sequence public._probe_seq from anon;
select is_empty('select name from relations_open_to_anon', 'and passes once the grants are gone');

grant execute on function public._probe_invoker() to anon;
select set_eq('select name from functions_anon_can_execute',
  array['is_username_available(text)', '_probe_invoker()'],
  'the function check reports a function granted to anon');

create function private._probe_helper() returns boolean language sql stable security definer
  set search_path = '' as 'select true';
grant execute on function private._probe_helper() to authenticated;
select set_eq('select name from private_functions_authenticated_can_execute',
  array['private.is_room_member(uuid)', 'private.shares_room_with(uuid)', 'private.is_room_topic_member()', 'private._probe_helper()'],
  'the K15 check reports a new private function granted to authenticated');

select * from finish();
rollback;
