// Whether npm, Node, TypeScript and bundlers find what the packages say they
// have. Looks at them as they would be published.

import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { PACKAGES, ROOT } from './lib/packages.mjs'

const tool = (name) => path.join(ROOT, 'node_modules', '.bin', name)
const run = (command, args, cwd) =>
  execFileSync(command, args, { cwd, stdio: 'inherit' })

for (const { folder, dir, name } of PACKAGES) {
  console.log(`\n── ${name}`)
  run(tool('publint'), ['--strict'], dir)
  // It cannot read .svelte files. The smoke test runs svelte-check instead.
  if (folder === 'svelte') continue
  run(tool('attw'), ['--pack', '.', '--profile', 'esm-only'], dir)
}
