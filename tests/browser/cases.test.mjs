// What each framework is particular about: markup from a server, state that is
// changed in place, both ways of a binding, and cleaning up.

import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'

import {
  openBrowser,
  openPage,
  paintedPixels,
  pixelsOf,
  serveRendered,
  until,
} from './page.mjs'

const ALL = ['react', 'svelte', 'solid', 'vue', 'angular']
const CASES = process.env.CASES?.split(',') ?? ALL

let browser

before(async () => {
  browser = await openBrowser()
})
after(() => browser?.close())

for (const name of CASES) {
  describe(name, () => {
    let server
    let visit
    const ask = (question, ...args) => visit.page.evaluate(question, ...args)
    const count = (selector) => visit.page.locator(selector).count()

    before(async () => {
      server = await serveRendered(name)
      visit = await openPage(browser, server.url)
    })
    after(async () => {
      await visit?.close()
      await server?.stop()
    })

    test('the server has everything but the charts', async () => {
      const html = await (await fetch(server.url)).text()
      assert.match(html, /<h1[^>]*>Round/)
      assert.match(html, /height:\s*400px/)
      assert.doesNotMatch(html, /<canvas/)
      assert.doesNotMatch(html, /data-testid="tool"/)
    })

    test('the page takes over', async () => {
      await until('candles', async () => {
        return (await paintedPixels(visit.page, 'candles')) > 1_000
      })
      assert.equal(await count('[data-chart]'), 1)
      assert.equal(await count('[data-depth-chart]'), 1)
      assert.equal(await visit.page.getByTestId('tool').textContent(), 'none')
      assert.equal(
        await ask(() => window.page.chart().getSnapshot().indicators.length),
        1,
      )
    })

    test('the chart is there for what comes after it', async () => {
      const log = await ask(() => window.page.log)
      assert.ok(log.includes('effect with a chart'), log.join())
      assert.ok(!log.includes('effect without a chart'), log.join())
      // StrictMode opens it twice, and cleans up after the first time.
      assert.deepEqual(
        log.filter((word) => !word.startsWith('effect')),
        name === 'react' ? ['ready', 'gone', 'ready'] : ['ready'],
      )
    })

    test('a bar that is added to the list of the page', async () => {
      const bars = () => ask(() => window.page.chart().data().length)
      assert.equal(await bars(), 200)
      await ask(() => window.page.addBar())
      await until('it', async () => (await bars()) === 201)
      // Plain, or its worker would refuse them.
      await ask(() => structuredClone(window.page.chart().data()))
    })

    test('a drawing that the page changes', async () => {
      await ask(() => window.page.paint('#ff0000'))
      await until('red', () =>
        ask(
          () =>
            window.page.chart().getSnapshot().drawings[0].color === '#ff0000',
        ),
      )
      await ask(() => structuredClone(window.page.chart().getSnapshot()))
    })

    test('a drawing that somebody changes on the chart', async () => {
      await ask(() =>
        window.page.chart().executeCommand({
          type: 'updateDrawing',
          payload: { id: 'level', patch: { price: 105 } },
        }),
      )
      await until('the page to know', () =>
        ask(() => window.page.drawings()[0].price === 105),
      )
      assert.equal(await ask(() => window.page.drawings()[0].color), '#ff0000')
    })

    test('and that the page changes again', async () => {
      const red = () => pixelsOf(visit.page, 'overlay', [255, 0, 0])
      const blue = () => pixelsOf(visit.page, 'overlay', [0, 0, 255])
      await until('a red line', async () => (await red()) > 500)
      await ask(() => window.page.paint('#0000ff'))
      await until('a blue one', async () => (await blue()) > 500)
      assert.equal(await red(), 0)
      assert.equal(await ask(() => window.page.drawings()[0].price), 105)
    })

    test('the bars on screen, both ways', async () => {
      await ask(() => window.page.look({ startIndex: 20, endIndex: 60 }))
      const shown = () =>
        ask(() => window.page.chart().getSnapshot().viewport.startIndex)
      await until('the chart to follow', async () => (await shown()) === 20)

      const box = await visit.page.locator('[data-chart]').boundingBox()
      const y = box.y + 200
      await visit.page.mouse.move(box.x + 300, y)
      await visit.page.mouse.down()
      await visit.page.mouse.move(box.x + 500, y, { steps: 20 })
      await visit.page.mouse.up()
      // It glides on for a moment, and then both stay where they are.
      let before
      await until('the page to follow', async () => {
        const chart = await shown()
        const isStill = chart === before
        before = chart
        const { startIndex } = await ask(() => window.page.viewport())
        await visit.page.waitForTimeout(150)
        return isStill && chart < 15 && startIndex === chart
      })
    })

    test('what the chart was given by hand stays', async () => {
      await ask(() =>
        window.page.chart().setOptions({ activeTool: 'line' }),
      )
      const tool = visit.page.getByTestId('tool')
      await until('the tool', async () => (await tool.textContent()) === 'line')
      await ask(() => window.page.again())
      await visit.page.getByRole('heading', { name: 'Round 1' }).waitFor()
      await visit.page.waitForTimeout(200)
      assert.equal(await tool.textContent(), 'line')
      await ask(() => window.page.chart().setOptions({ activeTool: null }))
    })

    test('the order book moves', async () => {
      const picture = () =>
        ask(() =>
          [...document.querySelectorAll('[data-depth-chart] canvas')]
            .map((canvas) => canvas.toDataURL())
            .join(),
        )
      const before = await picture()
      await ask(() => window.page.moveBook(250))
      await until('another picture', async () => (await picture()) !== before)
    })

    if (['react', 'vue', 'angular'].includes(name)) {
      test('a pointer that moves renders nothing around the chart', async () => {
        const box = await visit.page.locator('[data-chart]').boundingBox()
        const renders = await ask(() => window.page.renders())
        const tool = visit.page.getByTestId('tool')
        const toolRenders = await tool.getAttribute('data-renders')
        await visit.page.mouse.move(box.x + 100, box.y + 100)
        await visit.page.mouse.move(box.x + 600, box.y + 200, { steps: 40 })
        assert.equal(await ask(() => window.page.renders()), renders)
        assert.equal(await tool.getAttribute('data-renders'), toolRenders)
      })
    }

    if (['react', 'vue'].includes(name)) {
      test('<Activity> and <KeepAlive> put a chart away and get it back', async () => {
        const charts = (number) =>
          until(`${number} charts`, async () => {
            return (await count('[data-chart]')) === number
          })
        await ask(() => window.page.setActivity('visible'))
        await charts(2)
        await ask(() => window.page.setActivity('hidden'))
        await charts(1)
        await ask(() => window.page.setActivity('visible'))
        await charts(2)
        assert.equal(
          await ask(() => window.page.second().data().length),
          await ask(() => window.page.chart().data().length),
        )
        await ask(() => window.page.setActivity(null))
        await charts(1)
      })
    }

    test('goes without leaving anything behind', async () => {
      await ask(() => {
        window.last = window.page.chart()
        window.page.show(false)
      })
      await until('no chart', async () => (await count('[data-chart]')) === 0)
      assert.equal(await ask(() => Boolean(window.page.chart())), false)
      const log = await ask(() => window.page.log)
      assert.equal(log.findLast((word) => !word.startsWith('effect')), 'gone')
      // A price that comes too late.
      await ask(() =>
        window.last.applyTick({ seriesId: 'A', ts: Date.now(), price: 1 }),
      )
      await ask(() => window.page.show(true))
      await until('a chart', async () => (await count('[data-chart]')) === 1)
    })

    test('without a word in the console', () => {
      assert.deepEqual(visit.complaints, [])
    })
  })
}
