import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'

import { App } from './App'

export const render = () => ({
  head: '',
  body: renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
})
