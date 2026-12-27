import { afterEach, describe, expect, test } from 'bun:test'

import { INDICATOR_COMPUTE_DISPATCH } from '../core/indicators/compute/dispatch'
import { createIndicatorWorkerClient } from '../core/indicators/worker/worker-client'
import { makeBars } from './fixtures'
import type { IndicatorInstance, IndicatorWorkerRequest } from '../types'

/**
 * A page can refuse the worker before it starts: a content policy without
 * `worker-src`, a bundler that lost the file, a document without an address of
 * its own. `new Worker` throws then, and the indicators have to be worked out
 * on the page instead. Nobody notices when that breaks, except that a chart
 * never shows its indicators, so it is pinned here.
 */

const REFUSED = 'Refused to create a worker'

const originalWorker = Object.getOwnPropertyDescriptor(globalThis, 'Worker')

const setWorker = (value: unknown) => {
  Object.defineProperty(globalThis, 'Worker', {
    value,
    configurable: true,
    writable: true,
  })
}

afterEach(() => {
  if (originalWorker) {
    Object.defineProperty(globalThis, 'Worker', originalWorker)
  } else {
    delete (globalThis as { Worker?: unknown }).Worker
  }
})

const indicator: IndicatorInstance = {
  id: 'ema-1',
  type: 'EMA',
  seriesId: 'series-1',
  params: { period: 10 },
  pane: 'overlay',
  color: '#fff',
  visible: true,
}

const request = (bars = makeBars(60)): IndicatorWorkerRequest => ({
  requestId: 'request-1',
  indicator,
  bars,
  timeframeMs: 60_000,
})

describe('createIndicatorWorkerClient fallback', () => {
  test('falls back to inline compute when the page refuses the worker', async () => {
    let constructed = 0
    setWorker(
      class {
        constructor() {
          constructed += 1
          throw new TypeError(REFUSED)
        }
      },
    )

    const client = createIndicatorWorkerClient(true)
    const response = await client.compute(request())

    expect(constructed).toBe(1)
    expect(response.error).toBeUndefined()
    expect(response.requestId).toBe('request-1')
    expect(response.indicatorId).toBe('ema-1')
    expect(response.values.length).toBeGreaterThan(0)

    client.dispose()
  })

  test('the fallback returns the same values the dispatch table computes', async () => {
    setWorker(
      class {
        constructor() {
          throw new TypeError(REFUSED)
        }
      },
    )

    const bars = makeBars(60)
    const client = createIndicatorWorkerClient(true)
    const response = await client.compute(request(bars))

    const expected = INDICATOR_COMPUTE_DISPATCH.EMA({
      bars,
      params: indicator.params,
      timeframeMs: 60_000,
    })

    expect(response.values).toEqual(expected)

    client.dispose()
  })

  test('falls back to inline compute when Worker does not exist at all', async () => {
    delete (globalThis as { Worker?: unknown }).Worker

    const client = createIndicatorWorkerClient(true)
    const response = await client.compute(request())

    expect(response.error).toBeUndefined()
    expect(response.values.length).toBeGreaterThan(0)

    client.dispose()
  })

  test('never constructs a worker when workers are disabled', async () => {
    let constructed = 0
    setWorker(
      class {
        constructor() {
          constructed += 1
        }
      },
    )

    const client = createIndicatorWorkerClient(false)
    const response = await client.compute(request())

    expect(constructed).toBe(0)
    expect(response.values.length).toBeGreaterThan(0)

    client.dispose()
  })

  test('an unsupported indicator type reports an error instead of throwing', async () => {
    setWorker(
      class {
        constructor() {
          throw new TypeError(REFUSED)
        }
      },
    )

    const client = createIndicatorWorkerClient(true)
    const response = await client.compute({
      ...request(),
      indicator: { ...indicator, type: 'NotAnIndicator' as never },
    })

    expect(response.values).toEqual([])
    expect(response.error).toContain('Unsupported indicator type')

    client.dispose()
  })
})
