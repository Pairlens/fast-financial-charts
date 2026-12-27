import { applyTickToBars } from './tick-aggregator'
import type {
  BarAppendUpdate,
  ChartBar,
  ChartSeriesInput,
  SeriesReplaceUpdate,
  TickUpdate,
  Timeframe,
} from '../../types'

/** A list of bars as it was when a host gave it, to know it again. */
type HandedOver = {
  bars: Array<ChartBar>
  length: number
  last: ChartBar | undefined
}

const handOver = (bars: Array<ChartBar>): HandedOver => ({
  bars,
  length: bars.length,
  last: bars.at(-1),
})

/** Not when the host has added to its list in the meantime. */
const isSame = (before: HandedOver | undefined, now: HandedOver): boolean =>
  before?.bars === now.bars &&
  before.length === now.length &&
  before.last === now.last

export class SeriesStore {
  private readonly series = new Map<string, ChartSeriesInput>()

  private readonly handedOver = new Map<string, HandedOver>()

  private readonly order: Array<string> = []

  constructor(initialSeries: Array<ChartSeriesInput> = []) {
    this.replaceSeries({ series: initialSeries })
  }

  get isEmpty(): boolean {
    return !this.getPrimarySeriesRef()?.bars.length
  }

  /**
   * With `keepsKnownBars` a list of bars that was handed over before is not
   * taken again: the ones here are those, and have the ticks since then too.
   */
  replaceSeries(update: SeriesReplaceUpdate, keepsKnownBars = false): void {
    const before = new Map(this.series)
    const handedOver = new Map(this.handedOver)
    this.series.clear()
    this.handedOver.clear()
    this.order.length = 0

    for (const item of update.series) {
      const now = handOver(item.bars)
      const isKnown = keepsKnownBars && isSame(handedOver.get(item.id), now)
      this.series.set(item.id, {
        ...item,
        bars: (isKnown && before.get(item.id)?.bars) || item.bars.slice(),
      })
      this.handedOver.set(item.id, now)
      this.order.push(item.id)
    }
  }

  upsertSeries(input: ChartSeriesInput): void {
    this.series.set(input.id, {
      ...input,
      bars: input.bars.slice(),
    })

    if (!this.order.includes(input.id)) {
      this.order.push(input.id)
    }
  }

  applyTick(
    update: TickUpdate,
    timeframe: Timeframe,
  ): { appended: boolean; changedIndex: number } {
    const series = this.series.get(update.seriesId)

    if (!series) {
      const nextSeries: ChartSeriesInput = {
        id: update.seriesId,
        bars: [],
      }
      this.upsertSeries(nextSeries)
    }

    const target = this.series.get(update.seriesId)

    if (!target) {
      return {
        appended: false,
        changedIndex: -1,
      }
    }

    const aggregated = applyTickToBars(target.bars, update, timeframe)

    return {
      appended: aggregated.appended,
      changedIndex: aggregated.changedIndex,
    }
  }

  appendBar(update: BarAppendUpdate): void {
    const target = this.series.get(update.seriesId)

    if (!target) {
      this.upsertSeries({
        id: update.seriesId,
        bars: [update.bar],
      })
      return
    }

    target.bars.push(update.bar)
  }

  getSeries(options?: { clone?: boolean }): Array<ChartSeriesInput> {
    const clone = options?.clone ?? true
    return this.order
      .map((id) => this.series.get(id))
      .filter((value): value is ChartSeriesInput => Boolean(value))
      .map((item) => {
        if (!clone) {
          return item
        }

        return {
          ...item,
          bars: item.bars.slice(),
        }
      })
  }

  getSeriesById(
    id: string,
    options?: { clone?: boolean },
  ): ChartSeriesInput | undefined {
    const clone = options?.clone ?? true
    const series = this.series.get(id)

    if (!series) {
      return undefined
    }

    if (!clone) {
      return series
    }

    return {
      ...series,
      bars: series.bars.slice(),
    }
  }

  getPrimarySeries(options?: {
    clone?: boolean
  }): ChartSeriesInput | undefined {
    const primaryId = this.order[0]
    if (!primaryId) {
      return undefined
    }

    return this.getSeriesById(primaryId, options)
  }

  getSeriesRefs(): Array<ChartSeriesInput> {
    return this.getSeries({ clone: false })
  }

  getPrimarySeriesRef(): ChartSeriesInput | undefined {
    return this.getPrimarySeries({ clone: false })
  }

  /**
   * Get the rendering order of series IDs.
   */
  getSeriesOrder(): Array<string> {
    return this.order.slice()
  }

  /**
   * Reorder series by providing the desired order of IDs.
   * IDs not in the list are appended at the end; invalid IDs are ignored.
   */
  setSeriesOrder(orderedIds: Array<string>): void {
    const seen = new Set<string>()
    const next: Array<string> = []

    for (const id of orderedIds) {
      if (this.series.has(id) && !seen.has(id)) {
        next.push(id)
        seen.add(id)
      }
    }

    // Append any remaining series not in the provided list
    for (const id of this.order) {
      if (!seen.has(id)) {
        next.push(id)
      }
    }

    this.order.length = 0
    this.order.push(...next)
  }

  /**
   * Remove the last `count` bars from a series.
   */
  popBars(seriesId: string, count: number): number {
    const series = this.series.get(seriesId)
    if (!series || count <= 0) return 0

    const removed = Math.min(count, series.bars.length)
    series.bars.splice(series.bars.length - removed, removed)
    return removed
  }
}
