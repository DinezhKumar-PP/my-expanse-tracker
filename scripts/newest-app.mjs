// Puts the newest Android app at the tracker's own address, in frontend/public/app/, and shows the link to it. The page itself has
// no button for it. The app looks for its updates there. GitHub builds it (.github/workflows/android.yml), and the watchman runs
// this every five minutes.
//
//   npm run newest-app

import { execFileSync } from 'node:child_process'
import { createDecipheriv, createHash, pbkdf2Sync } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const FRONTEND = join(ROOT, 'frontend')
const KEY = join(homedir(), '.expense-tracker', 'app-signing.p12') // the one that signs the app. GitHub has it too, as a secret
const KEPT = 3 // somebody may be downloading the version before

if (existsSync(join(ROOT, '.env.local'))) process.loadEnvFile(join(ROOT, '.env.local'))
const linkTo = ({ file }) => `https://${process.env.PUBLIC_ADDRESS ?? '<your public address>'}/app/${file}`

const now = () => new Date().toLocaleString('sv-SE') // 2026-12-28 14:05:00, as in the other logs
const HIDDEN = { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000, windowsHide: true }
const github = (...parts) => execFileSync('gh', parts, HIDDEN)
const sha256 = (data) => createHash('sha256').update(data).digest('hex')

/** The opposite of "openssl enc -aes-256-cbc -pbkdf2 -iter 100000". Its files begin with "Salted__" and eight bytes of salt. */
function decrypt(data, password) {
  const secret = pbkdf2Sync(password, data.subarray(8, 16), 100_000, 48, 'sha256')
  const decipher = createDecipheriv('aes-256-cbc', secret.subarray(0, 32), secret.subarray(32))
  return Buffer.concat([decipher.update(data.subarray(16)), decipher.final()])
}

/** What a folder has: { versionCode, versionName, file, … }, or null. */
function newestIn(folder) {
  const list = join(folder, 'latest.json')
  return existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : null
}

/** The app from a run at GitHub, and what it says about it. */
function download(run) {
  const folder = mkdtempSync(join(tmpdir(), 'expense-tracker-app-'))
  try {
    github('run', 'download', String(run), '--name', 'for-the-tracker', '--dir', folder)
    const about = newestIn(folder)
    const app = decrypt(readFileSync(join(folder, 'app.enc')), sha256(readFileSync(KEY)))
    if (sha256(app) !== about.sha256) throw new Error('This is not the app that GitHub has built.')
    return { app, about }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

/** The list comes last, so that it never promises what is not there yet. */
function put({ app, about }, folder) {
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, about.file), app)
  writeFileSync(join(folder, 'latest.new'), `${JSON.stringify(about, null, 2)}\n`)
  renameSync(join(folder, 'latest.new'), join(folder, 'latest.json'))
  readdirSync(folder)
    .filter((name) => /^expense-tracker-[\d.]+\.apk$/.test(name))
    .sort((one, other) => other.localeCompare(one, 'en', { numeric: true }))
    .slice(KEPT)
    .forEach((name) => rmSync(join(folder, name)))
}

function update() {
  const folder = join(FRONTEND, 'public', 'app')
  const here = newestIn(folder)
  const [run] = JSON.parse(github(
    'run', 'list', '--workflow', 'android.yml', '--branch', 'main', '--status', 'success', '--limit', '1',
    '--json', 'databaseId,number',
  ))
  if (run && run.number > (here?.versionCode ?? 0)) {
    const build = download(run.databaseId)
    put(build, folder) // from here every new build of the page takes it along
    const finished = join(FRONTEND, 'dist')
    if (existsSync(finished)) put(build, join(finished, 'app')) // the page that people see now
    console.log(`${now()}  Version ${build.about.versionName} of the Android app is there: ${linkTo(build.about)}`)
  } else if (process.stdout.isTTY) {
    console.log(here ? `Version ${here.versionName} is the newest: ${linkTo(here)}` : 'GitHub has not built an app yet.')
  }
}

try {
  update()
} catch (error) {
  const why = error.path === 'gh' ? 'This needs the program gh from https://cli.github.com, signed in with "gh auth login".'
    : error.path === KEY ? `The key that signs the app is not there: ${KEY}`
      : error.stderr?.trim() || error.message
  console.error(`${now()}  There is no new Android app from GitHub. ${why}`)
  process.exitCode = 1
}
