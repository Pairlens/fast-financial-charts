// The same visit to the example of every framework. They look alike and do the
// same, so whatever a wrapper gets wrong shows up as a difference.

import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'

import {
  openBrowser,
  openPage,
  paintedPixels,
  paintedRows,
  serve,
  until,
} from './page.mjs'

const ALL = ['vanilla', 'react', 'svelte', 'solid', 'vue', 'angular']
const EXAMPLES = process.env.EXAMPLES?.split(',') ?? ALL

let browser

before(async () => {
  browser = await openBrowser()
})
after(() => browser?.close())

const VISITS = EXAMPLES.flatMap((name) => [
  [name, 'built'],
  [name, 'dev'],
])

for (const [name, how] of VISITS) {
  describe(`${name}, ${how}`, { timeout: 60_000 }, () => {
    let server
    let visit

    before(async () => {
      server = await serve(name, how)
      visit = await openPage(browser, server.url)
    })
    after(async () => {
      await visit?.close()
      await server?.stop()
    })

    const button = (label) =>
      visit.page.getByRole('button', { name: label, exact: true })
    // Vue leaves a space where a line of its template ends.
    const text = async (id) =>
      (await visit.page.getByTestId(id).textContent()).trim()
    const drawn = () => visit.page.locator('output').textContent()
    const plot = async (x, y) => {
      const box = await visit.page.locator('[data-chart]').boundingBox()
      return [box.x + box.width * x, box.y + box.height * y]
    }

    // Not every framework is done with a click when the click is.
    const pickLevel = async () => {
      const level = button('Draw a level')
      await level.click()
      await until(
        'the tool',
        async () => (await level.getAttribute('aria-pressed')) === 'true',
      )
      return level
    }

    test('one chart, with candles in it', async () => {
      await until('candles', async () => {
        return (await paintedPixels(visit.page, 'candles')) > 2_000
      })
      assert.equal(await visit.page.locator('[data-chart]').count(), 1)
    })

    test('says what is under the pointer', async () => {
      assert.match(await text('prices'), /Move over the chart/)
      await visit.page.mouse.move(...(await plot(0.4, 0.5)))
      await until('prices', async () => /^O [\d,.]+/.test(await text('prices')))
    })

    test('the last price moves', async () => {
      await visit.page.mouse.move(...(await plot(0.4, 0.5)))
      await visit.page.evaluate(() => {
        // Over the last bar, wherever that is.
        window.seen = new Set()
        const prices = document.querySelector('[data-testid=prices]')
        new MutationObserver(() => window.seen.add(prices.textContent)).observe(
          prices,
          { childList: true, characterData: true, subtree: true },
        )
      })
      const [right, y] = await plot(1, 0.5)
      for (let x = right - 70; x > right - 220; x -= 3) {
        await visit.page.mouse.move(x, y)
        await visit.page.waitForTimeout(30)
        if (/^O/.test(await text('prices'))) break
      }
      await visit.page.evaluate(() => window.seen.clear())
      await until('three prices of the last bar', () =>
        visit.page.evaluate(() => window.seen.size >= 3),
      )
    })

    test('shows another chart type', async () => {
      const candles = await paintedPixels(visit.page, 'candles')
      await visit.page.getByLabel('Chart type').selectOption('area')
      await until('an area', async () => {
        const area = await paintedPixels(visit.page, 'candles')
        return Math.abs(area - candles) > 10_000
      })
    })

    test('an indicator comes and goes', async () => {
      assert.equal(await text('averages'), '0 indicators')
      await button('Moving average').click()
      await until('it', async () => (await text('averages')) === '1 indicators')
      await button('Moving average').click()
      await until(
        'its end',
        async () => (await text('averages')) === '0 indicators',
      )
    })

    test('what is drawn is known outside, and can be taken away', async () => {
      for (const [count, y] of [
        [1, 0.3],
        [2, 0.6],
      ]) {
        const level = await pickLevel()
        await visit.page.mouse.click(...(await plot(0.5, y)))
        await until('a level', async () => (await drawn()) === `${count} drawn`)
        // The tool is put down after one, and the button knows.
        await until(
          'the tool to be put down',
          async () => (await level.getAttribute('aria-pressed')) === 'false',
        )
      }

      // Dragging it, which tells of a new place with every move.
      await visit.page.mouse.move(...(await plot(0.45, 0.6)))
      await visit.page.mouse.down()
      await visit.page.mouse.move(...(await plot(0.45, 0.8)), { steps: 25 })
      await visit.page.mouse.up()
      assert.equal(await drawn(), '2 drawn')
      const levels = await paintedRows(visit.page, 'overlay')
      assert.ok(
        levels.some((y) => Math.abs(y - 0.8) < 0.01),
        `it is where the pointer let go: ${levels}`,
      )

      await button('Clear').click()
      await until('none', async () => (await drawn()) === '0 drawn')
      await until('an empty chart', async () => {
        return (await paintedRows(visit.page, 'overlay')).length === 0
      })
    })

    test('a menu opens where it was asked for, and closes', async () => {
      const menu = visit.page.getByRole('menu')
      const [x, y] = await plot(0.3, 0.4)
      const open = async () => {
        await visit.page.mouse.click(x, y, { button: 'right' })
        await menu.waitFor()
      }
      await open()
      const box = await menu.boundingBox()
      assert.ok(Math.abs(box.x - x) < 3 && Math.abs(box.y - y) < 3)
      await visit.page.getByRole('menuitem', { name: 'Show all bars' }).click()
      await menu.waitFor({ state: 'hidden' })

      await open()
      await visit.page.keyboard.press('Escape')
      await menu.waitFor({ state: 'hidden' })

      await open()
      await visit.page.mouse.click(...(await plot(0.7, 0.7)))
      await menu.waitFor({ state: 'hidden' })
    })

    test('goes and comes back with what the page knows', async () => {
      await pickLevel()
      await visit.page.mouse.click(...(await plot(0.5, 0.4)))
      await until('a level', async () => (await drawn()) === '1 drawn')

      await button('Close').click()
      await until('no chart', async () => {
        return (await visit.page.locator('canvas').count()) === 0
      })
      await button('Open').click()
      await until('a picture', async () => {
        return (await paintedPixels(visit.page, 'candles')) > 2_000
      })
      assert.equal(await visit.page.locator('[data-chart]').count(), 1)
      assert.equal(await drawn(), '1 drawn')
      await until('the level', async () => {
        return (await paintedRows(visit.page, 'overlay')).length > 0
      })
    })

    test('without a word in the console', () => {
      assert.deepEqual(visit.complaints, [])
    })
  })
}
