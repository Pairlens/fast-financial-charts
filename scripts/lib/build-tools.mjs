import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)

// Progress goes to stderr, so that `npm pack --json`, which builds first, keeps
// a clean stdout.
export const log = (message) =>
  console.error(`[build] ${path.basename(process.cwd())}: ${message}`)

/** @returns {string[]} every file under `dir` matching `test` */
export const walk = (dir, test, found = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, test, found)
    else if (test(entry.name)) found.push(full)
  }
  return found
}

export const cleanDist = (dist) =>
  fs.rmSync(dist, { recursive: true, force: true })

// TypeScript 7 has no JavaScript API to build with and does not export its
// command line file, so that is found through package.json and run.
const TSC = path.join(
  path.dirname(require.resolve('typescript/package.json')),
  require('typescript/package.json').bin.tsc,
)

/** Runs tsc on a project file of the package. A diagnostic fails the build. */
export const tsc = (project) =>
  execFileSync(process.execPath, [TSC, '--project', project], {
    // It reports on stdout: see `log`.
    stdio: ['ignore', 2, 2],
  })
