import type {
  ChartEvent,
  ChartEventLog,
  ChartEventLogEntry,
} from '../../types'

/** Every event a chart can tell of. A new one that is missing here is a type error. */
const EVERY_EVENT: Record<ChartEvent['type'], true> = {
  contextmenu: true,
  hover: true,
  hudUpdate: true,
  click: true,
  dblclick: true,
  crosshairMove: true,
  visibleTimeRangeChange: true,
  sizeChange: true,
  selectionChange: true,
  drawingsChange: true,
  drawingPlacing: true,
  drawingPlaceChange: true,
  drawingWordsRequest: true,
  indicatorsChange: true,
  stateChange: true,
  indicatorComputeComplete: true,
}

export const CHART_EVENT_TYPES = Object.keys(EVERY_EVENT) as Array<
  ChartEvent['type']
>

/** Each press counts for itself. Of everything else only the last one matters. */
const PRESSES: ReadonlySet<ChartEvent['type']> = new Set([
  'click',
  'dblclick',
  'contextmenu',
])

const PRESSES_KEPT = 100

const kindOf = ({ type, payload }: ChartEvent): string => {
  if (!payload) return type
  if ('reason' in payload) return `${type}:${payload.reason}`
  if ('indicatorId' in payload) return `${type}:${payload.indicatorId}`
  return type
}

type Written = { order: number; entry: ChartEventLogEntry }

type Subscription = {
  types: Set<ChartEvent['type']>
  /** The last one of each kind. */
  latest: Map<string, Written>
  presses: Array<Written>
  missed: number
}

/**
 * What happened on the chart since somebody last asked. An agent has no
 * callback to be called on, so the chart writes it down until it is read.
 */
export class EventLog {
  private readonly subscriptions = new Map<string, Subscription>()

  private written = 0

  subscribe(types: Array<ChartEvent['type']>): { subscriptionId: string } {
    const subscriptionId = `sub_${Math.random().toString(36).slice(2, 9)}`
    this.subscriptions.set(subscriptionId, {
      types: new Set(types),
      latest: new Map(),
      presses: [],
      missed: 0,
    })
    return { subscriptionId }
  }

  /** Of every subscription, unless one is named. */
  unsubscribe(
    types: Array<ChartEvent['type']>,
    subscriptionId?: string,
  ): { removed: number } {
    let removed = 0
    for (const [id, subscription] of this.chosen(subscriptionId)) {
      for (const type of types) {
        if (subscription.types.delete(type)) removed += 1
      }
      if (subscription.types.size === 0) this.subscriptions.delete(id)
    }
    return { removed }
  }

  write(event: ChartEvent): void {
    this.written += 1
    for (const subscription of this.subscriptions.values()) {
      if (subscription.types.has(event.type)) {
        keep(subscription, event, this.written)
      }
    }
  }

  /** Oldest first, and gone from the log with that. */
  read(subscriptionId?: string): ChartEventLog {
    if (this.subscriptions.size === 0) {
      throw new Error('No subscription yet: call subscribeEvents first')
    }

    // Two subscriptions may both have heard of the same thing.
    const found = new Map<number, ChartEventLogEntry>()
    let missed = 0
    for (const [, subscription] of this.chosen(subscriptionId)) {
      const { latest, presses } = subscription
      for (const { order, entry } of [...latest.values(), ...presses]) {
        const known = found.get(order)
        if (!known || known.count < entry.count) found.set(order, entry)
      }
      missed += subscription.missed
      latest.clear()
      presses.length = 0
      subscription.missed = 0
    }

    return {
      events: Array.from(found)
        .sort(([a], [b]) => a - b)
        .map(([, entry]) => entry),
      missed,
    }
  }

  private chosen(subscriptionId?: string): Array<[string, Subscription]> {
    if (subscriptionId === undefined) return Array.from(this.subscriptions)
    const subscription = this.subscriptions.get(subscriptionId)
    if (!subscription) {
      throw new Error(`Subscription ${subscriptionId} not found`)
    }
    return [[subscriptionId, subscription]]
  }
}

const keep = (
  subscription: Subscription,
  event: ChartEvent,
  order: number,
): void => {
  const { latest, presses } = subscription
  const at = Date.now()

  if (PRESSES.has(event.type)) {
    presses.push({ order, entry: { ...event, at, count: 1 } })
    if (presses.length > PRESSES_KEPT) {
      presses.shift()
      subscription.missed += 1
    }
    return
  }

  const kind = kindOf(event)
  const count = (latest.get(kind)?.entry.count ?? 0) + 1
  latest.set(kind, { order, entry: { ...event, at, count } })
}
