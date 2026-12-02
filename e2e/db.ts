import { execFileSync } from 'node:child_process'

// Direct SQL on the local stack's database container, for test set-up only. The container
// name comes from project_id in supabase/config.toml; the same name exists in CI, where the
// stack is started in the job. Never used against the hosted project.
const DB_CONTAINER = 'supabase_db_karamel-hub'

export function sql(query: string): string {
  return execFileSync(
    'docker',
    ['exec', '-i', DB_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tA'],
    { input: query, encoding: 'utf8' },
  ).trim()
}

/**
 * "Time travel" for the timer: moves every session and pause of the user `seconds` into the
 * past, which is the same as the clock moving `seconds` forward. The timer reads the server's
 * clock (ADR-0003), so a fake browser clock alone would not do: the database would refuse a
 * break "in the future". Rows are moved oldest first, so no two sessions overlap on the way.
 */
export function moveUserTimeBack(email: string, seconds: number) {
  if (!/^[\w.@+-]+$/.test(email) || !Number.isFinite(seconds)) throw new Error('bad input')
  sql(`
    do $$
    declare
      v_user uuid := (select id from auth.users where email = '${email}');
      v_shift interval := make_interval(secs => ${seconds});
      r record;
    begin
      for r in select id from public.sessions where user_id = v_user order by started_at loop
        update public.sessions
        set started_at = started_at - v_shift, ended_at = ended_at - v_shift
        where id = r.id;
      end loop;
      for r in select id from public.session_pauses where user_id = v_user order by started_at loop
        update public.session_pauses
        set started_at = started_at - v_shift, ended_at = ended_at - v_shift
        where id = r.id;
      end loop;
    end $$;
  `)
}
