// Builds the Angular package with ng-packagr, which makes what the Angular CLI
// expects of a library: one module, partly compiled. The app compiles the rest
// with the Angular it has, so that this one works with all newer than its own.

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { cleanDist, log, walk } from './lib/build-tools.mjs'

const project = 'tsconfig.build.json'
fs.writeFileSync(
  project,
  JSON.stringify({
    extends: './tsconfig.json',
    compilerOptions: { noEmit: false, declaration: true },
  }),
)

cleanDist('dist')
try {
  execFileSync(
    process.execPath,
    [
      path.resolve('node_modules/ng-packagr/src/cli/main.js'),
      '--project',
      'ng-package.json',
      '--config',
      project,
    ],
    // stdout belongs to `npm pack --json`.
    { stdio: ['ignore', 2, 2] },
  )
} finally {
  fs.rmSync(project)
}
// It writes a package to publish from there. Ours is published from here.
for (const name of ['package.json', 'README.md', '.npmignore']) {
  fs.rmSync(path.join('dist', name), { force: true })
}
log(`${walk('dist', () => true).length} files in dist`)
