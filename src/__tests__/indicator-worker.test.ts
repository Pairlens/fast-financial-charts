import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { INDICATOR_COMPUTE_DISPATCH } from '../core/indicators/compute/dispatch'
import { IndicatorDesk } from '../core/indicators/worker/indicator-desk'
import { createIndicatorWorkerClient } from '../core/indicators/worker/worker-client'
import { makeBars } from './fixtures'
import type {
  WorkerProtocolRequest,
  WorkerProtocolResponse,
} from '../core/indicators/worker/protocol'
import type { ChartBar, IndicatorParams, IndicatorType } from '../types'

const MINUTE = 60_000

/**
 * The real two sides with a real copy in between, in one thread. A message
 * arrives later and in order, like between a page and its worker.
 */
class FakeWorker {
  static asked: Array<WorkerProtocolRequest> = []

  static answered: Array<WorkerProtocolResponse> = []

  onmessage: ((event: { data: WorkerProtocolResponse }) => void) | null = null

  private readonly desk = new IndicatorDesk()

  postMessage(message: WorkerProtocolRequest, transfer: Array<ArrayBuffer>) {
    const data = structuredClone(message, { transfer })
    FakeWorker.asked.push(structuredClone(data))
    setTimeout(() => {
      this.desk.handle(data, (answers) => {
        const response = structuredClone({ type: 'result' as const, answers })
        FakeWorker.answered.push(response)
        setTimeout(() => this.onmessage?.({ data: response }))
      })
    })
  }

  terminate() {}
}

const originalWorker = Object.getOwnPropertyDescriptor(globalThis, 'Worker')

let client: ReturnType<typeof createIndicatorWorkerClient>
let count = 0

beforeEach(() => {
  Object.defineProperty(globalThis, 'Worker', {
    value: FakeWorker,
    configurable: true,
    writable: true,
  })
  FakeWorker.asked = []
  FakeWorker.answered = []
  client = createIndicatorWorkerClient(true)
})

afterEach(() => {
  client.dispose()
  if (originalWorker) {
    Object.defineProperty(globalThis, 'Worker', originalWorker)
  } else {
    delete (globalThis as { Worker?: unknown }).Worker
  }
})

const ask = (
  type: IndicatorType,
  bars: Array<ChartBar>,
  options: { id?: string; seriesId?: string; params?: IndicatorParams } = {},
) => {
  count += 1
  return client.compute({
    requestId: `request-${count}`,
    indicator: {
      id: options.id ?? type,
      type,
      seriesId: options.seriesId ?? 'primary',
      params: options.params ?? {},
      pane: 'overlay',
      color: '#fff',
      visible: true,
    },
    bars,
    timeframeMs: MINUTE,
  })
}

const computed = (
  type: IndicatorType,
  bars: Array<ChartBar>,
  params: IndicatorParams = {},
) => INDICATOR_COMPUTE_DISPATCH[type]({ bars, params, timeframeMs: MINUTE })

const withTick = (bars: Array<ChartBar>, close: number): Array<ChartBar> => [
  ...bars.slice(0, -1),
  { ...bars[bars.length - 1], close, high: Math.max(close, bars.at(-1)!.high) },
]

const barsSent = () =>
  FakeWorker.asked
    .at(-1)!
    .steps.flatMap((step) => (step.kind === 'bars' ? [step.bars.length / 6] : []))

const valuesBack = () =>
  FakeWorker.answered.at(-1)!.answers.map((answer) => answer.values.length)

describe('the indicator worker', () => {
  test('every indicator has the values of a fresh compute, whatever happened before', async () => {
    const types = Object.keys(
      INDICATOR_COMPUTE_DISPATCH,
    ) as Array<IndicatorType>
    const start = makeBars(260)
    const ticked = withTick(start, 190)
    const appended = [...ticked, { ...makeBars(261)[260], close: 170 }]
    const history: Array<Array<ChartBar>> = [
      start,
      ticked,
      withTick(ticked, 20),
      appended,
      // Older bars in front, then the window moves on, then another market.
      [...makeBars(100).map((bar) => ({ ...bar, ts: bar.ts - 9e6 })), ...appended],
      appended.slice(30),
      makeBars(120, 40),
      [],
      start,
    ]

    for (const bars of history) {
      const answers = await Promise.all(types.map((type) => ask(type, bars)))
      answers.forEach((answer, index) => {
        expect(answer.error).toBeUndefined()
        expect(answer.values).toEqual(computed(types[index], bars))
      })
    }
  })

  test('a tick sends one bar and gets one value back', async () => {
    const bars = makeBars(5_000)
    await ask('EMA', bars)
    expect(barsSent()).toEqual([5_000])
    expect(valuesBack()[0]).toBeGreaterThan(4_900)

    await ask('EMA', withTick(bars, 1_000))
    expect(barsSent()).toEqual([1])
    expect(valuesBack()).toEqual([1])
  })

  test('new objects with the same prices are not new bars', async () => {
    const bars = makeBars(500)
    await ask('EMA', bars)
    await ask(
      'EMA',
      bars.map((bar) => ({ ...bar })),
    )
    expect(barsSent()).toEqual([])
    expect(valuesBack()).toEqual([0])
  })

  test('a bar that was changed in place is seen', async () => {
    const bars = makeBars(500)
    await ask('EMA', bars)
    bars[250].close += 5
    const { values } = await ask('EMA', bars)
    expect(values).toEqual(computed('EMA', bars))
  })

  test('what is asked in one go is sent in one go, the bars once', async () => {
    const bars = makeBars(300)
    await Promise.all(
      (['EMA', 'SMA', 'RSI', 'MACD'] as const).map((type) => ask(type, bars)),
    )
    expect(FakeWorker.asked).toHaveLength(1)
    expect(barsSent()).toEqual([300])
  })

  test('each answer is an array of its own', async () => {
    const bars = makeBars(100)
    const first = await ask('EMA', bars)
    const before = first.values.slice()
    const second = await ask('EMA', withTick(bars, 300))
    expect(second.values).not.toBe(first.values)
    expect(first.values).toEqual(before)
    // The values that are the same are the same objects: nothing to clean up.
    expect(second.values[10]).toBe(first.values[10])
  })

  test('asking again before the answer mixes nothing up', async () => {
    const bars = makeBars(200)
    const later = withTick(bars, 250)
    const last = withTick(bars, 90)
    const first = ask('EMA', bars)
    await Promise.resolve()
    const second = ask('EMA', later)
    await Promise.resolve()
    const third = ask('EMA', last, { params: { period: 5 } })

    expect((await first).values).toEqual(computed('EMA', bars))
    expect((await second).values).toEqual(computed('EMA', later))
    expect((await third).values).toEqual(computed('EMA', last, { period: 5 }))
  })

  test('two series, and two versions of one, in one go', async () => {
    const bars = makeBars(200)
    const other = makeBars(150, 30)
    const newer = withTick(bars, 400)
    const answers = await Promise.all([
      ask('EMA', bars, { id: 'a' }),
      ask('EMA', other, { id: 'b', seriesId: 'other' }),
      ask('EMA', newer, { id: 'c' }),
    ])
    expect(answers.map((answer) => answer.values)).toEqual([
      computed('EMA', bars),
      computed('EMA', other),
      computed('EMA', newer),
    ])
  })

  test('forgets series nobody asked about for long, and can learn them again', async () => {
    const bars = makeBars(50)
    for (let series = 0; series < 12; series += 1) {
      await ask('EMA', bars, { id: `ema-${series}`, seriesId: `s-${series}` })
    }
    const forgotten = FakeWorker.asked.flatMap(({ steps }) =>
      steps.flatMap((step) => (step.kind === 'forget' ? [step.seriesId] : [])),
    )
    expect(forgotten).toEqual(['s-0', 's-1', 's-2', 's-3'])

    const again = await ask('EMA', bars, { id: 'ema-0', seriesId: 's-0' })
    expect(barsSent()).toEqual([50])
    expect(again.values).toEqual(computed('EMA', bars))
  })

  test('an indicator nobody knows is an error, and the others go on', async () => {
    const bars = makeBars(60)
    const [unknown, known] = await Promise.all([
      ask('NotAnIndicator' as never, bars),
      ask('EMA', bars),
    ])
    expect(unknown.error).toContain('Unsupported indicator type')
    expect(unknown.values).toEqual([])
    expect(known.values).toEqual(computed('EMA', bars))
  })
})
