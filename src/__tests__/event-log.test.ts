import { describe, expect, test } from 'bun:test'

import { ChartStore } from '../core/engine/chart-store'
import { CommandBus } from '../core/engine/command-bus'
import { CHART_EVENT_TYPES, EventLog } from '../core/mcp/event-log'
import { makeBars } from './fixtures'
import type { ChartEvent, MouseEventParams } from '../types'

const press = (time: number): ChartEvent => ({
  type: 'click',
  payload: {
    time,
    point: { x: 1, y: 1 },
    price: null,
    seriesData: null,
  } satisfies MouseEventParams,
})

const size = (width: number): ChartEvent => ({
  type: 'sizeChange',
  payload: { width, height: 100 },
})

const computed = (indicatorId: string, valuesCount: number): ChartEvent => ({
  type: 'indicatorComputeComplete',
  payload: { indicatorId, valuesCount },
})

describe('EventLog', () => {
  test('tells what happened since the last read, and only that', () => {
    const log = new EventLog()
    log.write(press(1))
    log.subscribe(['click'])
    log.write(press(2))
    log.write(size(10))
    log.write(press(3))

    const { events, missed } = log.read()
    expect(missed).toBe(0)
    expect(events).toMatchObject([
      { type: 'click', payload: { time: 2 }, count: 1 },
      { type: 'click', payload: { time: 3 }, count: 1 },
    ])
    expect(events[0].at).toBeGreaterThan(1_700_000_000_000)
    expect(log.read()).toEqual({ events: [], missed: 0 })

    log.write(press(4))
    expect(log.read().events).toHaveLength(1)
  })

  test('of what goes on and on it keeps the last, and how often it was', () => {
    const log = new EventLog()
    log.subscribe(['sizeChange', 'click', 'indicatorComputeComplete'])
    for (let width = 1; width <= 500; width += 1) log.write(size(width))
    log.write(computed('rsi', 1))
    log.write(press(1))
    log.write(computed('ema', 1))
    log.write(computed('rsi', 2))

    expect(log.read().events).toMatchObject([
      { type: 'sizeChange', payload: { width: 500 }, count: 500 },
      { type: 'click', count: 1 },
      { payload: { indicatorId: 'ema', valuesCount: 1 }, count: 1 },
      { payload: { indicatorId: 'rsi', valuesCount: 2 }, count: 2 },
    ])
  })

  test('says how many presses were too many to keep', () => {
    const log = new EventLog()
    log.subscribe(['click'])
    for (let time = 1; time <= 130; time += 1) log.write(press(time))

    const { events, missed } = log.read()
    expect(missed).toBe(30)
    expect(events).toHaveLength(100)
    expect(events[0]).toMatchObject({ payload: { time: 31 } })
    expect(log.read().missed).toBe(0)
  })

  test('two agents read for themselves, and one hears nothing twice', () => {
    const log = new EventLog()
    const one = log.subscribe(['click']).subscriptionId
    const two = log.subscribe(['click', 'sizeChange']).subscriptionId
    log.write(press(1))
    log.write(size(1))

    expect(log.read(one).events).toHaveLength(1)
    expect(log.read(two).events).toHaveLength(2)

    log.write(press(2))
    log.write(size(2))
    expect(log.read().events).toHaveLength(2)

    expect(() => log.read('sub_unknown')).toThrow('not found')
  })

  test('stops when it is told to', () => {
    const log = new EventLog()
    const one = log.subscribe(['click', 'sizeChange']).subscriptionId
    log.subscribe(['click'])

    expect(log.unsubscribe(['click'], one)).toEqual({ removed: 1 })
    log.write(press(1))
    expect(log.read(one).events).toHaveLength(0)
    expect(log.read().events).toHaveLength(1)

    expect(log.unsubscribe(['click', 'sizeChange'])).toEqual({ removed: 2 })
    expect(() => log.read()).toThrow('subscribeEvents')
  })
})

describe('the events of a chart', () => {
  const setup = () => {
    const store = new ChartStore({
      props: {
        series: [{ id: 'BTC-USD', bars: makeBars(50) }],
        timeframe: '1m',
      },
    })
    const log = new EventLog()
    store.subscribe({ onEvent: (event) => log.write(event) })
    const bus = new CommandBus(store, {
      getVisibleData: () => null,
      screenshot: () => null,
      getCapabilities: () => {
        throw new Error('not here')
      },
      subscribeEvents: (events) => log.subscribe(events),
      unsubscribeEvents: (events, id) => log.unsubscribe(events, id),
      getEvents: (id) => log.read(id),
      undo: () => {},
      redo: () => {},
      resetDrawingHistory: () => {},
    })
    return bus
  }

  test('reach an agent through the commands', () => {
    const bus = setup()
    expect(bus.execute({ type: 'getEvents' })).toEqual({
      ok: false,
      error: 'No subscription yet: call subscribeEvents first',
    })

    bus.execute({
      type: 'subscribeEvents',
      payload: { events: CHART_EVENT_TYPES },
    })
    bus.execute({
      type: 'setDrawings',
      payload: {
        drawings: [
          {
            id: 'level',
            type: 'hline',
            price: 100,
            color: '#fff',
            lineWidth: 1,
            visible: true,
          },
        ],
      },
    })

    const { ok, result } = bus.execute({ type: 'getEvents' })
    expect(ok).toBe(true)
    expect(result).toMatchObject({
      missed: 0,
      events: expect.arrayContaining([
        expect.objectContaining({
          type: 'drawingsChange',
          payload: expect.objectContaining({ reason: 'replace' }),
        }),
      ]),
    })
  })
})
