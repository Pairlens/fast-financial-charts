import type {
  WorkerAnswer,
  WorkerProtocolRequest,
  WorkerProtocolResponse,
  WorkerStep,
} from './protocol'

/**
 * How long the first answer may take before the worker counts as dead. A
 * healthy one answers in single-digit milliseconds. One whose module URL failed
 * to load never answers at all and may not even fire onerror, which stalled the
 * indicators silently and forever.
 */
const FIRST_ANSWER_MS = 3000

/** A page that swaps one chart for another keeps the worker it has. */
const EMPTY_FOR_MS = 1000

let seats = 0

export type WorkerGuest = {
  onAnswers: (answers: Array<WorkerAnswer>) => void
  /** Nothing comes any more, also not for what was asked before. */
  onLost: (error: Error) => void
}

export type WorkerSeat = {
  /** Throws what `postMessage` throws, and then nothing was sent. */
  post: (steps: Array<WorkerStep>, handOver: Array<ArrayBuffer>) => void
  leave: () => void
}

/**
 * The worker all charts of a page compute their indicators in. With one each, a
 * page of ten charts loaded the same code ten times into ten threads.
 */
class PageWorker {
  private readonly guests = new Map<string, WorkerGuest>()

  private closing: ReturnType<typeof setTimeout> | null = null

  private deadline: ReturnType<typeof setTimeout> | null = null

  private proven = false

  constructor(
    private readonly worker: Worker,
    private readonly onGone: () => void,
  ) {
    this.worker.onmessage = (event: MessageEvent<WorkerProtocolResponse>) => {
      if (event.data?.type !== 'result') return
      this.proven = true
      this.stopDeadline()
      this.guests.get(event.data.chart)?.onAnswers(event.data.answers)
    }

    this.worker.onerror = (event) => {
      this.lose(new Error(event.message || 'Indicator worker failed'))
    }
  }

  seat(guest: WorkerGuest): WorkerSeat {
    if (this.closing !== null) clearTimeout(this.closing)
    this.closing = null

    seats += 1
    const chart = `chart-${seats}`
    this.guests.set(chart, guest)

    return {
      post: (steps, handOver) => {
        this.post({ type: 'compute', chart, steps }, handOver)
        if (!this.proven) this.startDeadline()
      },
      leave: () => {
        // Gone already when the worker is.
        if (!this.guests.delete(chart)) return
        this.post({ type: 'leave', chart })
        if (this.guests.size > 0) return
        this.stopDeadline()
        this.closing = setTimeout(() => this.close(), EMPTY_FOR_MS)
      },
    }
  }

  private post(
    message: WorkerProtocolRequest,
    handOver: Array<ArrayBuffer> = [],
  ): void {
    this.worker.postMessage(message, handOver)
  }

  private startDeadline(): void {
    this.deadline ??= setTimeout(
      () => this.lose(new Error('Indicator worker never responded')),
      FIRST_ANSWER_MS,
    )
  }

  private stopDeadline(): void {
    if (this.deadline !== null) clearTimeout(this.deadline)
    this.deadline = null
  }

  private lose(error: Error): void {
    if (this.guests.size > 0) {
      console.warn(
        '[charts] Indicator worker unavailable, falling back to inline compute (see performance.indicatorWorker):',
        error.message,
      )
    }
    const guests = Array.from(this.guests.values())
    this.guests.clear()
    this.close()
    for (const guest of guests) guest.onLost(error)
  }

  private close(): void {
    if (this.closing !== null) clearTimeout(this.closing)
    this.stopDeadline()
    this.worker.terminate()
    this.onGone()
  }
}

// Written out like this, or bundlers do not see that there is a worker.
const makeWorker = (): Worker =>
  new Worker(new URL('./indicator.worker.ts', import.meta.url), {
    type: 'module',
  })

let shared: PageWorker | null = null

/**
 * Throws where no worker can be made. After a lost one the next is a new one.
 * `make` is only asked for the first chart of a page.
 */
export const takeWorkerSeat = (
  guest: WorkerGuest,
  make: () => Worker = makeWorker,
): WorkerSeat => {
  shared ??= new PageWorker(make(), () => {
    shared = null
  })
  return shared.seat(guest)
}
