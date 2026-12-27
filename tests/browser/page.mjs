// Opens the examples as they are built, in a real browser.

import { build, createServer, preview } from 'vite'
import { chromium } from 'playwright-core'
import { execFileSync, spawn } from 'node:child_process'
import { on } from 'node:events'
import fs from 'node:fs'
import { createServer as createHttpServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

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
  const isAngular = name === 'angular'
  if (isAngular && how === 'dev') return serveAngular(root)
  if (how === 'dev') {
    const server = await createServer({
      root,
      logLevel: 'error',
      server: { port: 0, hmr: false, watch: null },
    })
    await server.listen()
    return { url: server.resolvedUrls.local[0], stop: () => server.close() }
  }
  if (isAngular) buildAngular(root)
  else await build({ root, logLevel: 'warn' })
  const server = await preview({
    root,
    build: { outDir: isAngular ? 'dist/browser' : 'dist' },
    preview: { port: 0 },
  })
  return { url: server.resolvedUrls.local[0], stop: () => server.close() }
}

// Angular apps are built and served by a command of their own.
const NG = 'node_modules/@angular/cli/bin/ng.js'

const buildAngular = (root) =>
  execFileSync(process.execPath, [NG, 'build'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'inherit'],
  })

const serveAngular = async (root) => {
  const options = ['--port=0', '--no-live-reload', '--no-watch']
  const server = spawn(process.execPath, [NG, 'serve', ...options], {
    cwd: root,
    // On GitHub it colors what it says, the middle of the address too.
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  let said = ''
  for await (const [words] of on(server.stdout, 'data', { close: ['end'] })) {
    said += words
    const [url] = /http:\/\/localhost:\d+\//.exec(said) ?? []
    if (url) return { url, stop: () => server.kill() }
  }
  throw new Error(`ng serve ended without an address:\n${said}`)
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

/** How many pixels of a layer have this color, all of it. */
export const pixelsOf = (page, layer, color) =>
  page.evaluate(
    ([name, [red, green, blue]]) => {
      const canvas = document.querySelector(`[data-chart-layer="${name}"]`)
      const { width, height } = canvas
      const copy = new OffscreenCanvas(width, height).getContext('2d')
      copy.drawImage(canvas, 0, 0)
      const { data } = copy.getImageData(0, 0, width, height)
      let count = 0
      for (let at = 0; at < data.length; at += 4) {
        const isIt =
          data[at] === red &&
          data[at + 1] === green &&
          data[at + 2] === blue &&
          data[at + 3] === 255
        if (isIt) count += 1
      }
      return count
    },
    [layer, color],
  )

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

const CASES = path.resolve(EXAMPLES, '../tests/cases')

/** What a page needs of Vite. React comes as CommonJS, which has to be bundled. */
const CONFIGS = {
  react: async () => ({
    plugins: [(await import('@vitejs/plugin-react')).default()],
    bundled: [
      'react',
      'react/jsx-dev-runtime',
      'react/jsx-runtime',
      'react-dom',
      'react-dom/client',
    ],
  }),
  svelte: async () => ({
    plugins: [
      (await import('@sveltejs/vite-plugin-svelte')).svelte({
        configFile: false,
      }),
    ],
    bundled: [],
  }),
  solid: async () => ({
    plugins: [(await import('@solidjs/vite-plugin')).default({ ssr: true })],
    bundled: [],
  }),
  vue: async () => ({
    plugins: [(await import('@vitejs/plugin-vue')).default()],
    bundled: ['vue'],
  }),
}

/** Files and markup as Vite makes them, while it is asked. */
const renderWithVite = async (name, root, server) => {
  const { plugins, bundled } = await CONFIGS[name]()
  const vite = await createServer({
    root,
    configFile: false,
    cacheDir: path.join(root, 'node_modules/.vite'),
    plugins,
    appType: 'custom',
    logLevel: 'error',
    // All known beforehand: finding one more would load the page again.
    optimizeDeps: { noDiscovery: true, include: bundled },
    server: { middlewareMode: true, hmr: { server }, watch: null },
  })
  const entry = fs.existsSync(path.join(root, 'server.ts'))
    ? '/server.ts'
    : '/server.tsx'
  return {
    files: vite.middlewares,
    respond: async (url) => {
      const template = await vite.transformIndexHtml(
        url,
        fs.readFileSync(path.join(root, 'index.html'), 'utf8'),
      )
      const { render } = await vite.ssrLoadModule(entry)
      const { head, body } = await render()
      return template
        .replace('<!--head-->', () => head)
        .replace('<!--app-->', () => body)
    },
    stop: () => vite.close(),
  }
}

/** Files and markup of an app that `ng build` has built. */
const renderWithAngular = async (root) => {
  buildAngular(root)
  const dist = path.join(root, 'dist')
  const { render } = await import(
    pathToFileURL(path.join(dist, 'server/server.mjs'))
  )
  const template = fs.readFileSync(
    path.join(dist, 'server/index.server.html'),
    'utf8',
  )
  return {
    files: (request, response, next) => {
      const file = path.join(dist, 'browser', path.basename(request.url))
      if (!file.endsWith('.js') || !fs.existsSync(file)) return next()
      response.setHeader('content-type', 'text/javascript')
      response.end(fs.readFileSync(file))
    },
    respond: () => render(template),
    stop: () => {},
  }
}

/**
 * Serves a page of tests/cases as an app with server rendering would: the
 * markup is made here, and the page takes over from there.
 */
export const serveRendered = async (name) => {
  const root = path.join(CASES, name)
  const server = createHttpServer()
  const { files, respond, stop } =
    name === 'angular'
      ? await renderWithAngular(root)
      : await renderWithVite(name, root, server)
  server.on('request', (request, response) => {
    files(request, response, async () => {
      try {
        const html = await respond(request.url)
        response.setHeader('content-type', 'text/html')
        response.end(html)
      } catch (error) {
        response.statusCode = 500
        response.end(String(error?.stack ?? error))
      }
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    stop: async () => {
      await stop()
      server.closeAllConnections()
      server.close()
    },
  }
}
