// Builds the package it is run in: `node ../../scripts/build.mjs`.
//
//   dist/  JavaScript modules and their declarations, one file for each source
//          file, so that a bundler takes what an app uses and every entry point
//          shares one copy of the rest.

import { cleanDist, emit } from './lib/build-tools.mjs'

cleanDist('dist')
emit('dist')
