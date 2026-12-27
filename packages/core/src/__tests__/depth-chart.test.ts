import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { createDepthChart } from '../depth-chart'
import { openFakePage } from './fake-page'
import type { DepthChartHoverInfo } from '../depth-chart'

let page: ReturnType<typeof openFakePage>

beforeEach(() => {
  page = openFakePage()
  // Says how large it is as soon as it is asked to look.
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: class {
      constructor(private readonly tell: (entries: Array<unknown>) => void) {}

      observe(): void {
        this.tell([{ contentRect: { width: 800, height: 400 } }])
      }

      disconnect(): void {}
    },
  })
})

afterEach(() => page.close())

const data = {
  bids: [
    { price: 99, size: 1 },
    { price: 98, size: 2 },
  ],
  asks: [
    { price: 101, size: 1 },
    { price: 102, size: 2 },
  ],
}

describe('createDepthChart', () => {
  const setUp = () => {
    const told: Array<DepthChartHoverInfo | null> = []
    const host = page.host()
    const chart = createDepthChart(host as unknown as HTMLElement, {
      data,
      onHover: (info) => told.push(info),
    })
    page.frame()
    const canvas = host.children[0].children[0]
    const move = (type: string, clientX = 0): void => {
      canvas.dispatchEvent(
        Object.assign(new Event(type), { clientX, clientY: 100 }),
      )
      page.frame()
    }
    return { host, chart, told, move }
  }

  test('tells what is under the pointer, and once that nothing is', () => {
    const { chart, told, move } = setUp()
    move('mousemove', 200)
    expect(told).toHaveLength(1)
    expect(told[0]?.side).toBe('bid')

    move('mouseleave')
    expect(told.at(-1)).toBeNull()
    const { length } = told

    // Books move many times a second: silence about nothing.
    chart.setOptions({ data: { ...data } })
    page.frame()
    expect(told).toHaveLength(length)
  })

  test('takes itself off the page and stays harmless', () => {
    const { host, chart } = setUp()
    chart.destroy()
    expect(host.children).toHaveLength(0)
    chart.setOptions({ data, theme: { grid: '#fff' } })
    chart.destroy()
    page.frame()
  })
})
