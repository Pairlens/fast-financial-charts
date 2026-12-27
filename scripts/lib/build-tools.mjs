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

/**
 * Compiles `src` into `outDir`: modules with their declarations. A diagnostic
 * fails the build.
 */
export const emit = (outDir) => {
  const project = 'tsconfig.build.json'
  fs.writeFileSync(
    project,
    JSON.stringify({
      extends: './tsconfig.json',
      compilerOptions: {
        noEmit: false,
        declaration: true,
        sourceMap: true,
        inlineSources: true,
        outDir,
        rootDir: 'src',
      },
    }),
  )
  try {
    // It reports on stdout: see `log`.
    execFileSync(process.execPath, [TSC, '--project', project], {
      stdio: ['ignore', 2, 2],
    })
  } finally {
    fs.rmSync(project)
  }
  completeImports(outDir)
}

const HAS_EXTENSION = /\.(js|jsx|mjs|cjs|json|node)$/

/** Where `spec`, as written in `file`, leads to. Null when nowhere. */
const complete = (file, spec) => {
  if (HAS_EXTENSION.test(spec)) return spec
  const base = path.resolve(path.dirname(file), spec)
  if (fs.existsSync(`${base}.jsx`)) return `${spec}.jsx`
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

/**
 * tsc leaves relative imports as they are in the source, without an extension.
 * Node needs the path of a file, so they are completed here, and the build
 * fails on one that leads nowhere.
 */
const completeImports = (dir) => {
  const lost = []
  const files = walk(dir, (name) => /\.(jsx?|d\.ts)$/.test(name))
  for (const file of files) {
    let code = fs.readFileSync(file, 'utf8')
    for (const pattern of IMPORTS) {
      code = code.replace(pattern, (match, keyword, gap, quote, spec) => {
        const found = complete(file, spec)
        if (found === null) lost.push(`${file} -> ${spec}`)
        return found === null
          ? match
          : `${keyword}${gap}${quote}${found}${quote}`
      })
    }
    code = code.replace(WORKER_URL, '$1$2$3.js$2')
    fs.writeFileSync(file, code)
  }
  if (lost.length > 0) {
    console.error(`[build] imports that lead nowhere:\n  ${lost.join('\n  ')}`)
    process.exit(1)
  }
  log(`${files.length} files in ${path.relative('.', dir)}`)
}
