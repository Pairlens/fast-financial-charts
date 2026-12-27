import { describe, expect, test } from 'bun:test'

import { IndicatorRunner } from '../core/indicators/indicator-runner'
import type {
  IndicatorComputation,
  IndicatorInstance,
  IndicatorValuePoint,
} from '../types'

const indicator = (
  id: string,
  params: IndicatorInstance['params'] = { period: 20 },
): IndicatorInstance => ({
  id,
  type: 'EMA',
  seriesId: 'A',
  params,
  pane: 'overlay',
  color: '#fff',
  visible: true,
})

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type Asked = {
  indicator: IndicatorInstance
  answer: (value: number) => void
  fail: () => void
}

const setUp = (first: Array<IndicatorInstance>) => {
  const state = { indicators: first }
  const asked: Array<Asked> = []
  const shown = new Map<string, IndicatorComputation>()
  const rounds: Array<Array<string>> = []
  const runner = new IndicatorRunner({
    indicators: () => state.indicators,
    compute: (item) =>
      new Promise<Array<IndicatorValuePoint>>((resolve, reject) => {
        asked.push({
          indicator: item,
          answer: (value) => resolve([{ ts: 0, value }]),
          fail: () => reject(new Error('no')),
        })
      }),
    current: (id) => shown.get(id),
    onComputed: (computations) => {
      rounds.push(computations.map((entry) => entry.indicator.id))
      for (const entry of computations) shown.set(entry.indicator.id, entry)
    },
    onDropped: (ids) => ids.forEach((id) => shown.delete(id)),
  })
  const value = (id: string) => shown.get(id)?.values[0].value
  return { state, asked, shown, rounds, runner, value }
}

describe('IndicatorRunner', () => {
  test('ticks without a pause do not starve the indicators', async () => {
    const { asked, runner } = setUp([indicator('a')])
    const until = Date.now() + 500
    while (Date.now() < until) {
      runner.schedule()
      asked.at(-1)?.answer(1)
      await wait(10)
    }
    runner.dispose()
    expect(asked.length).toBeGreaterThanOrEqual(3)
    expect(asked.length).toBeLessThanOrEqual(6)
  })

  test('new data waits for a slow answer, then asks again', async () => {
    const { asked, runner, value } = setUp([indicator('a')])
    runner.run()
    runner.run()
    runner.run()
    expect(asked).toHaveLength(1)

    asked[0].answer(1)
    await wait(0)
    expect(value('a')).toBe(1)

    await wait(120)
    expect(asked).toHaveLength(2)
    asked[1].answer(2)
    await wait(120)
    expect(value('a')).toBe(2)
    expect(asked).toHaveLength(2)
  })

  test('a slow indicator does not hold up the one next to it', async () => {
    const { asked, runner, value } = setUp([indicator('slow'), indicator('b')])
    runner.run()
    asked[1].answer(7)
    await wait(0)
    expect(value('b')).toBe(7)
    expect(value('slow')).toBeUndefined()
  })

  test('new settings do not wait, and the old answer no longer counts', async () => {
    const { state, asked, runner, value } = setUp([indicator('a')])
    runner.run()
    state.indicators = [indicator('a', { period: 50 })]
    runner.run()
    expect(asked).toHaveLength(2)

    asked[1].answer(50)
    asked[0].answer(20)
    await wait(0)
    expect(value('a')).toBe(50)
  })

  test('a new colour is not a reason to compute twice at once', () => {
    const { state, asked, runner } = setUp([indicator('a')])
    runner.run()
    state.indicators = [{ ...indicator('a'), color: '#000' }]
    runner.run()
    expect(asked).toHaveLength(1)
    runner.dispose()
  })

  test('answers that arrive together come in one round', async () => {
    const { asked, runner, rounds } = setUp([indicator('a'), indicator('b')])
    runner.run()
    asked[0].answer(1)
    asked[1].answer(2)
    await wait(0)
    expect(rounds).toEqual([['a', 'b']])
  })

  test('one failure keeps the values, a lasting one does not', async () => {
    const { asked, runner, value } = setUp([indicator('a')])
    runner.run()
    asked[0].answer(1)
    await wait(0)

    for (const left of [1, 1, undefined]) {
      runner.run()
      asked.at(-1)!.fail()
      await wait(0)
      expect(value('a')).toBe(left)
    }
  })

  test('values made with other settings go when the new ones fail', async () => {
    const { state, asked, runner, value } = setUp([indicator('a')])
    runner.run()
    asked[0].answer(1)
    await wait(0)

    state.indicators = [indicator('a', { period: -1 })]
    runner.run()
    asked[1].fail()
    await wait(0)
    expect(value('a')).toBeUndefined()
  })

  test('a removed indicator stays gone when its answer comes', async () => {
    const { state, asked, runner, shown } = setUp([indicator('a')])
    runner.run()
    state.indicators = []
    runner.run()
    asked[0].answer(1)
    await wait(0)
    expect(shown.size).toBe(0)
  })
})
