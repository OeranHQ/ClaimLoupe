// Run from the ClaimLoupe checkout. All database operations target local state.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const major = Number(process.versions.node.split('.')[0]);
if (major < 24) throw new Error('Use Node.js 24 LTS or later for ClaimLoupe.');

function run(program, args, options = {}) {
  const result = spawnSync(program, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

const vars = '.dev.vars';
if (!existsSync(vars)) {
  writeFileSync(vars, 'RESEARCH_KEY=' + randomBytes(32).toString('hex') + '\n', { flag: 'wx', mode: 0o600 });
} else if (!/^\s*RESEARCH_KEY\s*=\s*[^\s#]+/m.test(readFileSync(vars, 'utf8'))) {
  throw new Error('Your existing .dev.vars needs a non-empty RESEARCH_KEY. Add it and rerun setup.');
}

// Only fixed commands reach a shell on Windows, where npm is a command script.
const npmOptions = { shell: process.platform === 'win32' };
if (!existsSync('node_modules/vinext/dist/cli.js')) run('npm', ['ci'], npmOptions);
run('npm', ['run', 'build'], npmOptions);
const built = JSON.parse(readFileSync('dist/server/wrangler.json', 'utf8'));
const binding = built.d1_databases?.find(item => item.binding === 'DB');
if (!binding) throw new Error('Missing DB binding in the built Worker.');
const localConfig = '.sites-runtime/claimloupe-local-migrations.json';
mkdirSync(path.dirname(localConfig), { recursive: true });
writeFileSync(localConfig, JSON.stringify({
  name: built.name, compatibility_date: built.compatibility_date,
  d1_databases: [{ ...binding, migrations_dir: '../drizzle' }],
}, null, 2));
run(process.execPath, [
  '--import', './scripts/sites-env.mjs', './node_modules/wrangler/bin/wrangler.js',
  'd1', 'migrations', 'apply', 'DB', '--local', '--config', localConfig,
  '--persist-to', path.resolve('.wrangler/state'),
]);
console.log('Local database prepared. Start the application with npm run dev. The coordinator key is in .dev.vars.');
