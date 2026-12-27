import { mergeApplicationConfig } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import { provideServerRendering } from '@angular/platform-server'
import type { BootstrapContext } from '@angular/platform-browser'

import { App } from './app'
import { config } from './config'

const onServer = mergeApplicationConfig(config, {
  providers: [provideServerRendering()],
})

export default (context: BootstrapContext) =>
  bootstrapApplication(App, onServer, context)
