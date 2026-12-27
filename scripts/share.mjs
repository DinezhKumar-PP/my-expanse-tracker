// Gives the app a public address through a Cloudflare tunnel, for as long as this runs: npm run share
// "npm start" has to be running too. Every start gets a new address, unless this PC has a fixed one (see README.md).

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { build, preview } from 'vite';

const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
if (existsSync(here('.env.local'))) process.loadEnvFile(here('.env.local'));
const fixed = process.env.PUBLIC_ADDRESS;

const root = here('frontend');
// The watchman asks for the last build, so that a restart never puts half-finished work online
if (!process.argv.includes('--last-build') || !existsSync(here('frontend/dist/index.html'))) {
  await build({ root, mode: 'development', logLevel: 'warn' }); // this mode only adds the demo button (.env.development)
}
const { config } = await preview({ root, preview: { allowedHosts: [fixed ?? '.trycloudflare.com'] } });

const door = ['--url', `http://localhost:${config.preview.port}`];
const tunnel = spawn('cloudflared', [
  'tunnel', '--no-autoupdate', '--protocol', 'http2', ...(fixed ? ['run', ...door, 'expense-tracker'] : door),
], { stdio: ['ignore', 'ignore', 'pipe'] });

tunnel.on('error', () => {
  console.error('Cloudflare\'s program is missing. Install it with: winget install Cloudflare.cloudflared');
  process.exit(1);
});
tunnel.on('exit', (code) => process.exit(code ?? 1));
process.on('exit', () => tunnel.kill());
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit());

let address = fixed && `https://${fixed}`;
let announced = false;
for await (const line of createInterface({ input: tunnel.stderr })) {
  address ??= line.match(/https:\/\/[\w-]+\.trycloudflare\.com/)?.[0];
  if (line.includes(' ERR ')) console.error(line);
  if (line.includes('Registered tunnel connection') && !announced) {
    announced = true;
    await setTimeout(5000); // whoever asks for a new name too early is told for minutes that there is none
    console.log(`The app is open to everyone who has this address: ${address}`);
  }
}
