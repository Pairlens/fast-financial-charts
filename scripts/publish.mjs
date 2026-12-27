// Publishes what npm does not have yet, the core first.
//
//   node scripts/publish.mjs --dry-run    says what it would do
//
// Runs in .github/workflows/publish.yml, which npm trusts to publish these
// packages. npm can only trust a workflow with a package it knows, so the first
// version of a new package goes up by hand (docs/RELEASING.md). That is looked
// at before anything is published: a release goes out whole or not at all.

import { execFileSync } from 'node:child_process'
import { PACKAGES } from './lib/packages.mjs'

const isDryRun = process.argv.includes('--dry-run')

/** Versions npm has. Nothing for a package it does not know. */
const versionsOf = async (name) => {
  const answer = await fetch(`https://registry.npmjs.org/${name}`, {
    headers: { accept: 'application/vnd.npm.install-v1+json' },
  })
  if (answer.status === 404) return undefined
  if (!answer.ok) throw new Error(`npm answers ${answer.status} about ${name}`)
  return Object.keys((await answer.json()).versions)
}

const { GITHUB_REF_TYPE: refType, GITHUB_REF_NAME: tag } = process.env
const [{ version }] = PACKAGES
if (refType === 'tag' && tag !== `v${version}`) {
  console.error(`The tag is ${tag}, the packages are at ${version}.`)
  process.exit(1)
}

const known = await Promise.all(PACKAGES.map(({ name }) => versionsOf(name)))
const strangers = PACKAGES.filter((_, at) => !known[at])
if (strangers.length > 0 && !isDryRun) {
  console.error(
    `npm does not know ${strangers.map(({ name }) => name).join(', ')} yet. ` +
      'Nothing was published. See docs/RELEASING.md, "A new package".',
  )
  process.exit(1)
}

for (const [at, { dir, name }] of PACKAGES.entries()) {
  if (known[at]?.includes(version)) {
    console.log(`${name} ${version} is already there`)
    continue
  }
  // 3.1.0-beta.1 must not become what `npm install` gives everybody.
  const channel = version.includes('-') ? 'next' : 'latest'
  console.log(`${name} ${version} -> ${channel}`)
  if (isDryRun) continue
  execFileSync(
    'npm',
    ['publish', '--provenance', '--access', 'public', '--tag', channel],
    { cwd: dir, stdio: 'inherit' },
  )
}
