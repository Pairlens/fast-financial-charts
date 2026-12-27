import { renderApplication } from '@angular/platform-server'

import bootstrap from './main.server'

export const render = (document: string) =>
  renderApplication(bootstrap, { document, url: '/' })
