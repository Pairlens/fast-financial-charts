// What somebody gets who installs the packages.
//
// Packs them exactly as npm would publish them, and with those files:
//
//   1. Copies every example out of this repository, installs it from the
//      tarballs, builds it and checks its types. A name that is not
//      exported, a file that was not packed or a peer that does not resolve
//      fails here and nowhere else.
//   2. Loads every entry point of the core in Node, with import and require.
//   3. Bundles them with esbuild, which knows nothing of TypeScript.
//   4. Reads the declarations with each major version of TypeScript that people
//      still build with, both ways of finding modules, the declarations checked
//      themselves and not only what they are used for.

import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { CORE, PACKAGES, ROOT, WRAPPERS, readJson } from './lib/packages.mjs'

/** Entry points of the core -> something that has to be in there. */
const ENTRIES = {
  '': 'createChart',
  '/types': null, // Nothing but types: it only has to load.
  '/depth-chart': 'createDepthChart',
  '/indicators': 'createDefaultIndicatorRegistry',
  '/drawings': null,
  '/theme': 'resolveTheme',
  '/mcp': 'createChartMcpAdapter',
}

/** Is a worker, and listens as soon as it loads: for bundlers only. */
const WORKER = `${CORE.name}/worker`

const TYPESCRIPT = {
  'typescript-5': '^5.9.3',
  'typescript-6': '^6.0.0',
  'typescript-7': '^7.1.2',
}

const log = (message) => console.log(`[smoke] ${message}`)

const exec = promisify(execFile)
const run = async (command, args, cwd) => {
  try {
    const { stdout } = await exec(command, args, {
      cwd,
      maxBuffer: 64 * 1024 * 1024,
    })
    return stdout
  } catch (error) {
    throw new Error(
      `${command} ${args.join(' ')}\n${error.stdout ?? ''}${error.stderr ?? ''}`,
    )
  }
}
const install = (cwd) =>
  run('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], cwd)
const writeJson = (file, value) =>
  fs.writeFileSync(file, JSON.stringify(value, null, 2))

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ffc-smoke-'))
/** Name of a package -> how to install the packed one. */
const packed = {}

const pack = async () => {
  // One after the other: the core is built first, and the others need it.
  for (const { dir, name } of PACKAGES) {
    const answer = JSON.parse(
      await run('npm', ['pack', '--json', '--pack-destination', work], dir),
    )
    const [info] = Array.isArray(answer) ? answer : Object.values(answer)
    const files = info.files.map((file) => file.path)
    for (const needed of ['LICENSE', 'README.md', 'package.json']) {
      if (!files.includes(needed)) throw new Error(`${name} has no ${needed}`)
    }
    if (files.some((file) => /(^src\/|\.tsx$|(?<!\.d(\.svelte)?)\.ts$)/.test(file))) {
      throw new Error(`${name} ships its source`)
    }
    packed[name] = `file:${path.join(work, info.filename)}`
    log(`${name}: ${(info.size / 1024).toFixed(0)} kB, ${files.length} files`)
  }
}

const checkExample = async (name) => {
  const app = path.join(work, 'examples', name)
  const manifest = readJson(path.join(app, 'package.json'))
  for (const dependency of Object.keys(manifest.dependencies)) {
    if (packed[dependency]) manifest.dependencies[dependency] = packed[dependency]
  }
  writeJson(path.join(app, 'package.json'), manifest)
  await install(app)
  await run('npm', ['run', 'build'], app)
  await run('npm', ['run', 'typecheck'], app)
  log(`example ${name}: installs, builds, and its types are right`)
}

const checkExamples = async () => {
  const from = path.join(ROOT, 'examples')
  const to = path.join(work, 'examples')
  fs.cpSync(from, to, {
    recursive: true,
    filter: (file) => !/[\\/](node_modules|dist)$/.test(file),
  })
  fs.copyFileSync(
    path.join(ROOT, 'tsconfig.base.json'),
    path.join(work, 'tsconfig.base.json'),
  )
  // What they share is next to them, and finds the core in one of them.
  fs.symlinkSync(
    path.join(to, 'vanilla/node_modules'),
    path.join(to, 'shared/node_modules'),
    'junction',
  )
  await checkExample('vanilla')
  await Promise.all(WRAPPERS.map(({ folder }) => checkExample(folder)))
}

const checkCore = async () => {
  const app = path.join(work, 'plain')
  fs.mkdirSync(app)
  const react = WRAPPERS.find(({ folder }) => folder === 'react').name
  writeJson(path.join(app, 'package.json'), {
    name: 'smoke',
    private: true,
    type: 'module',
    dependencies: {
      [CORE.name]: packed[CORE.name],
      [react]: packed[react],
      react: '^19.3.1',
    },
    devDependencies: {
      '@types/react': '^19.3.4',
      esbuild: '^0.28.2',
      ...Object.fromEntries(
        Object.entries(TYPESCRIPT).map(([name, range]) => [
          name,
          `npm:typescript@${range}`,
        ]),
      ),
    },
  })
  await install(app)

  const names = Object.keys(ENTRIES).map((entry) => `${CORE.name}${entry}`)
  const checks = (load) =>
    Object.entries(ENTRIES)
      .map(([entry, needed]) => {
        const name = JSON.stringify(`${CORE.name}${entry}`)
        return needed
          ? `if (!(${load}(${name})).${needed}) throw new Error('no ${needed} in ' + ${name})`
          : `${load}(${name})`
      })
      .join('\n')
  fs.writeFileSync(path.join(app, 'import.mjs'), checks('await import'))
  fs.writeFileSync(path.join(app, 'require.cjs'), checks('require'))
  await run('node', ['import.mjs'], app)
  await run('node', ['require.cjs'], app)
  log('Node: import and require of every entry point')

  names.push(react, WORKER)
  const everything = names
    .map((name, at) => `export * as entry${at} from ${JSON.stringify(name)}`)
    .join('\n')
  fs.writeFileSync(path.join(app, 'everything.js'), everything)
  fs.writeFileSync(path.join(app, 'everything.ts'), everything)
  await run(
    path.join(app, 'node_modules/.bin/esbuild'),
    [
      'everything.js',
      '--bundle',
      '--format=esm',
      '--platform=browser',
      '--target=es2022',
      '--external:react',
      '--outfile=bundle.js',
    ],
    app,
  )
  log('esbuild: every entry point')

  const versions = Object.keys(TYPESCRIPT)
  for (const [module, moduleResolution] of [
    ['ESNext', 'Bundler'],
    ['Node20', 'Node16'],
  ]) {
    const project = `tsconfig.${moduleResolution}.json`
    writeJson(path.join(app, project), {
      compilerOptions: {
        target: 'ES2022',
        module,
        moduleResolution,
        lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        types: [],
        strict: true,
        skipLibCheck: false,
        noEmit: true,
      },
      files: ['everything.ts'],
    })
    await Promise.all(
      versions.map(async (name) => {
        const home = path.join(app, 'node_modules', name)
        const { version, bin } = readJson(path.join(home, 'package.json'))
        await run('node', [path.join(home, bin.tsc), '-p', project], app)
        log(`TypeScript ${version}, moduleResolution ${moduleResolution}`)
      }),
    )
  }
}

let failed = false
try {
  await pack()
  await Promise.all([checkExamples(), checkCore()])
  log('all is well')
} catch (error) {
  failed = true
  console.error(`[smoke] FAILED: ${error.message}`)
} finally {
  fs.rmSync(work, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
