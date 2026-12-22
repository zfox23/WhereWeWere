/**
 * Open a Band Class file as someone's class: what "Open a class file" does in
 * the toy's edit mode, from the server shell.
 *
 *   docker compose exec -T server node dist/plugins/music/scripts/open-class-file.js --user <username> [--replace] < class.json
 *
 * It won't write over characters already written unless --replace is given.
 */

// First, as the server does: the plugins and the job runner need each other.
import '../../../server/src/plugins/registry';
import { pool } from '../../../server/src/db';
import { requireScriptUser } from '../../../server/src/scripts/scriptUser';
import { band } from '../services/bandHost';

const USAGE = 'open-class-file --user <username> [--replace] < class.json';

async function main() {
  const { user, rest } = await requireScriptUser(process.argv.slice(2), USAGE);
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  const state = await band.openFile(user.id, JSON.parse(text), rest.includes('--replace'));
  console.log(`${user.username}'s class is now the file's: ${state.cast.length + state.guests.length} members.`);
}

main()
  .catch((err) => {
    console.error((err as Error).message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
