#!/usr/bin/env node
// Makes the folder to send to a client: the app's source plus a docker-compose.yml that builds it and
// runs it with its own MariaDB. The client needs only Docker (and internet for the first build).
//
//   npm run docker:export
//
//   release/hc-waybill/              zip this folder (or send it as it is), without your own .env
//     docker-compose.yml, .env.example, README.txt   from docker/client/
//     app/                           the source (git-tracked files, without android/docs; with the latest APK)
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const root = join(import.meta.dirname, '..')
const outDir = join(root, 'release', 'hc-waybill')
const skip = /^(android|android-shell|docs|docker)\/|^release\/(?!hc-waybill\.apk$)/

// Only app/ is replaced: a .env or anything else put in the folder (e.g. to test it) stays.
rmSync(join(outDir, 'app'), { recursive: true, force: true })
mkdirSync(join(outDir, 'app'), { recursive: true })

// Never ship the local .env (it holds real accounts): the client fills in their own from .env.example.
for (const f of ['docker-compose.yml', '.env.example', 'README.txt']) cpSync(join(root, 'docker', 'client', f), join(outDir, f))

const files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n')
for (const f of files) {
  if (!f || skip.test(f) || !existsSync(join(root, f))) continue
  cpSync(join(root, f), join(outDir, 'app', f))
}

console.log(`Done: ${outDir}\nZip that folder and send it. The client follows README.txt.`)
