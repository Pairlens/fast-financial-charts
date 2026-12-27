import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
)

export const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

/**
 * What this repository publishes, in the order it has to be published: the
 * others need the core.
 */
export const PACKAGES = [
  'core',
  'react',
  'svelte',
  'solid',
  'vue',
  'angular',
].map((folder) => {
  const dir = path.join(ROOT, 'packages', folder)
  const { name, version } = readJson(path.join(dir, 'package.json'))
  return { folder, dir, name, version }
})

export const [CORE, ...WRAPPERS] = PACKAGES
