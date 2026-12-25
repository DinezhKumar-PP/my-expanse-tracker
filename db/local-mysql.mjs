// Runs a MySQL server just for this project: port 3307, data in db/data/.
// It uses the MySQL programs already installed on this PC, but it is separate
// from any MySQL server you already run (normally on port 3306).

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { join, resolve } from 'node:path';

const PORT = 3307;
const root = resolve(import.meta.dirname, '..');
// Must not start with a dot: MySQL skips its own files inside hidden folders and won't start.
const dataDir = join(root, 'db', 'data');
const setupSql = join(root, 'db', 'setup.sql');
const backendSettings = join(root, 'backend', 'src', 'main', 'resources', 'application-dev.properties');

function findMysqld() {
  if (process.env.MYSQLD) return process.env.MYSQLD;

  const installs = 'C:\\Program Files\\MySQL';
  if (existsSync(installs)) {
    const servers = readdirSync(installs)
      .filter((name) => name.startsWith('MySQL Server'))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .map((name) => join(installs, name, 'bin', 'mysqld.exe'))
      .filter(existsSync);
    if (servers.length > 0) return servers[0];
  }
  return 'mysqld'; // fall back to whatever is on PATH
}

function isRunning() {
  return new Promise((done) => {
    const socket = connect(PORT, '127.0.0.1');
    socket.once('connect', () => { socket.destroy(); done(true); });
    socket.once('error', () => done(false));
  });
}

function createDataDir(mysqld) {
  console.log('First run: creating the database files, this can take a minute...');
  // Build in a temporary folder so an interrupted first run never leaves half a database behind.
  const unfinished = `${dataDir}.tmp`;
  rmSync(unfinished, { recursive: true, force: true });
  const result = spawnSync(mysqld, ['--no-defaults', '--initialize', `--datadir=${unfinished}`], { stdio: 'inherit' });
  if (result.error) {
    console.error(`Could not run ${mysqld}. Install MySQL 8, or set MYSQLD to the full path of mysqld.`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`MySQL could not create its files. See the .err file in ${unfinished}`);
    process.exit(1);
  }
  renameSync(unfinished, dataDir);
}

if (process.env.DB_URL || !readFileSync(backendSettings, 'utf8').includes(`:${PORT}/`)) {
  console.log('The backend is set to use another MySQL server, so this one is not started.');
  process.exit(0);
}

if (await isRunning()) {
  console.log(`MySQL is already running on port ${PORT}.`);
  process.exit(0);
}

const mysqld = findMysqld();
if (!existsSync(dataDir)) createDataDir(mysqld);

const server = spawn(mysqld, [
  '--no-defaults',
  `--datadir=${dataDir}`,
  `--port=${PORT}`,
  '--bind-address=127.0.0.1', // reachable from this PC only
  '--mysqlx=OFF',
  '--disable-log-bin',
  '--performance-schema=OFF', // saves about 200 MB of memory
  '--console',
  '--log-error-verbosity=1',
  `--init-file=${setupSql}`,
], { stdio: 'inherit' });

server.on('error', () => {
  console.error(`Could not run ${mysqld}. Install MySQL 8, or set MYSQLD to the full path of mysqld.`);
  process.exit(1);
});
server.on('exit', (code) => process.exit(code ?? 0));

// Ctrl+C also reaches MySQL, so wait here for it to shut down cleanly.
process.on('SIGINT', () => {});
