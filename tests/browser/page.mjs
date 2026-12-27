// Opens the examples as they are built, in a real browser.

import { build, createServer, preview } from 'vite'
import { chromium } from 'playwright-core'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const EXAMPLES = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../examples',
)

/** `CHROME` is the path of a browser. Without it, the Chrome of this computer. */
export const openBrowser = () =>
  chromium.launch({
    ...(process.env.CHROME
      ? { executablePath: process.env.CHROME }
      : { channel: 'chrome' }),
    // WebGL2 on a computer without a graphics card.
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })

/**
 * Serves an example: `built` for production, or `dev` as while somebody works
 * on it, when every framework checks more and warns more.
 */
export const serve = async (name, how) => {
  const root = path.join(EXAMPLES, name)
  if (how === 'dev') {
    const server = await createServer({
      root,
      logLevel: 'error',
      server: { port: 0, hmr: false, watch: null },
    })
    await server.listen()
    return { url: server.resolvedUrls.local[0], stop: () => server.close() }
  }
  await build({ root, logLevel: 'warn' })
  const server = await preview({ root, preview: { port: 0 } })
  return { url: server.resolvedUrls.local[0], stop: () => server.close() }
}

/** A page of its own, with everything it complains about. */
export const openPage = async (browser, url) => {
  const context = await browser.newContext({
    viewport: { width: 1000, height: 600 },
  })
  // WebGL forgets a picture once it is shown. These tests count its pixels.
  await context.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype
    HTMLCanvasElement.prototype.getContext = function (kind, options) {
      return getContext.call(this, kind, {
        ...options,
        preserveDrawingBuffer: true,
      })
    }
  })
  const page = await context.newPage()
  const complaints = []
  page.on('pageerror', (error) => complaints.push(String(error)))
  page.on('console', (message) => {
    const text = message.text()
    // The driver, about the pixels these tests read back.
    if (text.includes('GL Driver Message')) return
    if (['error', 'warning'].includes(message.type())) complaints.push(text)
  })
  await page.goto(url)
  return { page, complaints, close: () => context.close() }
}

/** Until `check` answers with something true. */
export const until = async (what, check) => {
  const end = Date.now() + 10_000
  for (;;) {
    const answer = await check()
    if (answer) return answer
    if (Date.now() > end) throw new Error(`Waited in vain for: ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

/** The alpha of every pixel of a layer of the chart. */
const alphaOf = (page, layer) =>
  page.evaluateHandle((name) => {
    const canvas = document.querySelector(`[data-chart-layer="${name}"]`)
    if (!canvas?.width) return { width: 0, height: 0, alpha: [] }
    const { width, height } = canvas
    const copy = new OffscreenCanvas(width, height)
    const context = copy.getContext('2d')
    context.drawImage(canvas, 0, 0)
    const { data } = context.getImageData(0, 0, width, height)
    const alpha = new Uint8Array(width * height)
    for (let at = 0; at < alpha.length; at += 1) alpha[at] = data[at * 4 + 3]
    return { width, height, alpha }
  }, layer)

/** How many pixels of a layer are painted. */
export const paintedPixels = async (page, layer) => {
  const picture = await alphaOf(page, layer)
  return picture.evaluate(({ alpha }) => alpha.filter(Boolean).length)
}

/** Where lines run across the plot, from 0 at the top to 1. The time axis is no line. */
export const paintedRows = async (page, layer) => {
  const picture = await alphaOf(page, layer)
  return picture.evaluate(({ width, height, alpha }) => {
    const rows = []
    for (let y = 0; y < height * 0.95; y += 1) {
      const row = alpha.subarray(y * width, (y + 1) * width)
      if (row.filter((value) => value > 100).length > width / 3) {
        rows.push(y / height)
      }
    }
    return rows
  })
}
