// Dumps the hosted (linked) project's data to backups/YYYY-MM-DD-HHMM-hosted-data.sql.
// Run before every `db push` to the hosted project (ADR-0030): `npm run db:backup`.
// The file contains auth.users (emails, password hashes): backups/ is git-ignored, never share it.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';

const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const stamp =
  `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` +
  `-${pad(now.getHours())}${pad(now.getMinutes())}`;
const file = `backups/${stamp}-hosted-data.sql`;

if (existsSync(file)) {
  console.error(`${file} already exists; wait a minute and run again.`);
  process.exit(1);
}
mkdirSync('backups', { recursive: true });

// One command string with shell: true, so the supabase.cmd shim also runs on Windows.
// Every part of the string is fixed or generated above; nothing comes from user input.
const result = spawnSync(`supabase db dump --remote --data-only -f ${file}`, {
  shell: true,
  stdio: 'inherit',
});

if (result.status !== 0) {
  console.error(`Backup failed (exit code ${result.status ?? 'none'}). Do not run db push.`);
  process.exit(result.status || 1);
}
if (!existsSync(file) || statSync(file).size === 0) {
  console.error(`Backup failed: ${file} is missing or empty. Do not run db push.`);
  process.exit(1);
}
console.log(`Backup saved: ${file} (${statSync(file).size} bytes)`);
