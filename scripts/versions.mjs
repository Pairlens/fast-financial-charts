// All packages have the same version, and the wrappers ask for a core that is
// at least as new as they are. The badge in the README says it too.
//
//   node scripts/versions.mjs          fails when that is not so
//   node scripts/versions.mjs 3.1.0    makes it so

import fs from 'node:fs'
import path from 'node:path'
import { badges } from './lib/badges.mjs'
import { CORE, PACKAGES, ROOT, readJson } from './lib/packages.mjs'

const [wanted] = process.argv.slice(2)
if (wanted && !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(wanted)) {
  console.error(`Not a version: ${wanted}`)
  process.exit(1)
}
const version = wanted ?? CORE.version
const range = `^${version}`
const ours = new Set(PACKAGES.map(({ name }) => name))

const manifests = [
  ...PACKAGES.map(({ dir }) => dir),
  ...fs
    .readdirSync(path.join(ROOT, 'examples'))
    .map((name) => path.join(ROOT, 'examples', name)),
].map((dir) => path.join(dir, 'package.json'))

let isInStep = true
for (const file of manifests) {
  const manifest = readJson(file)
  const before = JSON.stringify(manifest)
  if (ours.has(manifest.name)) manifest.version = version
  for (const kind of ['dependencies', 'peerDependencies']) {
    for (const name of Object.keys(manifest[kind] ?? {})) {
      if (ours.has(name)) manifest[kind][name] = range
    }
  }
  if (JSON.stringify(manifest) === before) continue
  if (wanted) {
    fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`)
  } else {
    isInStep = false
    console.error(`${path.relative(ROOT, file)} is not at ${version}`)
  }
}

for (const [file, svg] of badges(version)) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === svg) continue
  if (wanted) {
    fs.writeFileSync(file, svg)
  } else {
    isInStep = false
    console.error(`${path.relative(ROOT, file)} is not at ${version}`)
  }
}

if (!isInStep) {
  console.error(`Run: node scripts/versions.mjs ${version}`)
  process.exit(1)
}
console.log(`Everything is at ${version}`)
