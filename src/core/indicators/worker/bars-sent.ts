import { BAR_FIELDS } from './protocol'
import type { BarsStep } from './protocol'
import type { ChartBar } from '../../../types'

const WIDTH = BAR_FIELDS.length

/**
 * What the worker has of one series. It holds the numbers and not the bars,
 * because a host may hand over new objects with the same prices, or change an
 * object it handed over before.
 */
export class BarsSent {
  private numbers = new Float64Array(0)

  private count = 0

  /** The step that brings the worker up to date, null when it is. */
  update(seriesId: string, bars: ReadonlyArray<ChartBar>): BarsStep | null {
    const from = this.firstDifferent(bars)
    if (from === bars.length && from === this.count) return null

    this.makeRoom(bars.length)
    for (let index = from; index < bars.length; index += 1) {
      const bar = bars[index]
      let at = index * WIDTH
      for (const field of BAR_FIELDS) {
        this.numbers[at] = bar[field]
        at += 1
      }
    }
    this.count = bars.length

    return {
      kind: 'bars',
      seriesId,
      from,
      bars: this.numbers.slice(from * WIDTH, bars.length * WIDTH),
    }
  }

  private firstDifferent(bars: ReadonlyArray<ChartBar>): number {
    const { numbers } = this
    const shared = Math.min(this.count, bars.length)
    for (let index = 0; index < shared; index += 1) {
      const bar = bars[index]
      const at = index * WIDTH
      if (
        numbers[at] !== bar.ts ||
        numbers[at + 1] !== bar.open ||
        numbers[at + 2] !== bar.high ||
        numbers[at + 3] !== bar.low ||
        numbers[at + 4] !== bar.close ||
        numbers[at + 5] !== bar.volume
      ) {
        return index
      }
    }
    return shared
  }

  private makeRoom(count: number): void {
    if (count * WIDTH <= this.numbers.length) return
    // Some more than asked for, so not every new bar moves everything.
    const next = new Float64Array(Math.ceil(count * 1.25) * WIDTH)
    next.set(this.numbers)
    this.numbers = next
  }
}
