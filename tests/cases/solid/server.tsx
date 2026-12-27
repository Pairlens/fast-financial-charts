import { generateHydrationScript, renderToString } from '@solidjs/web'

import { App } from './App'

export const render = () => ({
  head: generateHydrationScript(),
  body: renderToString(() => <App />),
})
