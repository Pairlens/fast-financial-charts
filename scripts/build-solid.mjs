// Builds the Solid package, which has to be there twice:
//
//   dist/source/  For the `solid` condition. The JSX is still in it, because an
//                 app compiles it with its own settings: for the browser, for
//                 the server, or so that the one can take over from the other.
//   dist/         Compiled for the browser, for tools that know nothing of Solid.

import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { cleanDist, emit, log, walk } from './lib/build-tools.mjs'

const { transform } = createRequire(path.resolve('package.json'))(
  '@solidjs/compiler',
)

cleanDist('dist')
emit('dist/source')

const files = walk('dist/source', (name) => /\.jsx?$/.test(name))
for (const file of files) {
  const source = fs
    .readFileSync(file, 'utf8')
    .replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n')
  const code = file.endsWith('.jsx')
    ? transform(source, { filename: file, generate: 'dom' }).code
    : source
  const target = path.join('dist', path.relative('dist/source', file))
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(
    target.replace(/\.jsx$/, '.js'),
    code.replace(/(\bfrom\s+['"]\.[^'"]*)\.jsx(['"])/g, '$1.js$2'),
  )
}
log(`${files.length} files in dist`)
