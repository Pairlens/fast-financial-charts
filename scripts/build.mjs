// Builds the package it is run in: `node ../../scripts/build.mjs`.
//
//   dist/  JavaScript modules and their declarations, one file for each source
//          file, so that a bundler takes what an app uses and every entry point
//          shares one copy of the rest.
//
// tsc leaves the relative imports as they are in the source, without an
// extension. Node needs the path of a file, so they are completed here, and the
// build fails on one that leads nowhere.

import fs from 'node:fs'
import path from 'node:path'
import { cleanDist, log, tsc, walk } from './lib/build-tools.mjs'

const DIST = path.resolve('dist')
const PROJECT = 'tsconfig.build.json'

cleanDist(DIST)
fs.writeFileSync(
  PROJECT,
  JSON.stringify({
    extends: './tsconfig.json',
    compilerOptions: {
      noEmit: false,
      declaration: true,
      sourceMap: true,
      inlineSources: true,
      outDir: 'dist',
      rootDir: 'src',
    },
  }),
)
try {
  tsc(PROJECT)
} finally {
  fs.rmSync(PROJECT)
}

const HAS_EXTENSION = /\.(js|mjs|cjs|json|node)$/

/** Where `spec`, as written in `file`, leads to. Null when nowhere. */
const complete = (file, spec) => {
  if (HAS_EXTENSION.test(spec)) return spec
  const base = path.resolve(path.dirname(file), spec)
  // A file with nothing but types has declarations only.
  const exists = (at) => fs.existsSync(`${at}.js`) || fs.existsSync(`${at}.d.ts`)
  if (exists(base)) return `${spec}.js`
  if (exists(path.join(base, 'index'))) return `${spec}/index.js`
  return null
}

const IMPORTS = [
  // import x from './y'   |   export * from './y'   |   import './y'
  /\b(from|import)(\s+)(['"])(\.[^'"]*)\3/g,
  // import('./y'), the types in declarations included
  /\b(import)(\s*\()(['"])(\.[^'"]*)\3/g,
]

// `new Worker(new URL('./x.worker.ts', import.meta.url))` names a source file.
const WORKER_URL = /(\bnew URL\(\s*)(['"])(\.[^'"]*)\.tsx?\2/g

const lost = []
const files = walk(DIST, (name) => /\.(js|d\.ts)$/.test(name))
for (const file of files) {
  let code = fs.readFileSync(file, 'utf8')
  for (const pattern of IMPORTS) {
    code = code.replace(pattern, (match, keyword, gap, quote, spec) => {
      const found = complete(file, spec)
      if (found === null) lost.push(`${path.relative(DIST, file)} -> ${spec}`)
      return found === null ? match : `${keyword}${gap}${quote}${found}${quote}`
    })
  }
  code = code.replace(WORKER_URL, '$1$2$3.js$2')
  fs.writeFileSync(file, code)
}

if (lost.length > 0) {
  console.error(`[build] imports that lead nowhere:\n  ${lost.join('\n  ')}`)
  process.exit(1)
}
log(`${files.length} files in dist`)
