// Before npm packs a package, which this is run in: builds it, and puts the
// documents next to it that live at the root of the repository.

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { CORE, ROOT } from './lib/packages.mjs'

const isCore = path.resolve('.') === CORE.dir
const DOCUMENTS = isCore
  ? ['LICENSE', 'README.md', 'CHANGELOG.md', 'INDICATORS.md']
  : ['LICENSE']

for (const name of DOCUMENTS) {
  fs.copyFileSync(path.join(ROOT, name), path.resolve(name))
}

// A wrapper is built against the types of the core.
const run = (dir) =>
  execFileSync('bun', ['run', 'build'], {
    cwd: dir,
    // stdout belongs to `npm pack --json`.
    stdio: ['ignore', 2, 2],
  })
if (!isCore && !fs.existsSync(path.join(CORE.dir, 'dist'))) run(CORE.dir)
run('.')
