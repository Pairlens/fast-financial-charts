import { viewportFromPreset, viewportSpan } from '../data/viewport-slicer'
import {
  NOTCH_EASE_TAU_MS,
  STREAM_EASE_TAU_MS,
  anchorIndexAt,
  clampSpan,
  easeTowards,
  spanAroundAnchor,
} from './zoom-math'
import type { ChartViewport } from '../../types'
import type { ChartHost } from './chart-host'
import type { Plot } from './plot'

/** A pointer that stood still this long before it was let go throws nothing. */
const REST_MS = 60

/** Bars per 16 ms. Slower than this is no throw. */
const THROW_SPEED = 0.5

const SCROLL_MS = 300

/** What a chart opens with if the host says nothing. */
const OPENING_PRESET = { type: 'last-bars', bars: 120 } as const

/**
 * Where wheel zoom is heading. Each wheel event moves the target span (in log
 * space, so in and out cancel) and re-reads the anchor under the cursor; a rAF
 * loop eases the displayed span toward it. A burst of mouse notches therefore
 * compounds into one motion that speeds up and settles, and a trackpad stream
 * is smoothed by less than a frame.
 */
type Glide = {
  targetSpan: number
  anchorIndex: number
  anchorRatio: number
  tau: number
  lastTime: number
  frame: number
}

/** Moves the window along the time axis: by hand, by itself, and to a stop. */
export class ViewportMotion {
  /** How fast the chart is dragged, in bars per 16 ms. */
  private speed = 0

  private lastX = 0

  private lastTime = 0

  private throwFrame: number | null = null

  private glide: Glide | null = null

  private scrollFrame: number | null = null

  constructor(
    private readonly host: ChartHost,
    private readonly plot: Plot,
  ) {}

  private get viewport(): ChartViewport {
    return this.host.store.getStateRef().viewport
  }

  /** Stops whatever moves by itself: a throw, a zoom, a scroll. */
  stop(): void {
    this.stopThrow()
    this.stopGlide()
    this.stopScroll()
  }

  // ── Along the axis ──

  /** Never past the first bar: the same number of bars stays on screen. */
  shiftBy(bars: number, from: ChartViewport = this.viewport): void {
    const shift = Math.max(bars, -from.startIndex)
    this.host.store.setViewport({
      startIndex: from.startIndex + shift,
      endIndex: from.endIndex + shift,
    })
  }

  /**
   * The chart follows a pointer that went from `startX` to `x`, pixel for pixel
   * and not a bar at a time.
   */
  drag(start: ChartViewport, startX: number, x: number): void {
    const { width } = this.plot
    const span = viewportSpan(start)

    const now = performance.now()
    const dt = now - this.lastTime
    if (dt > 0 && dt < 100) {
      this.speed = -(x - this.lastX) * (span / width) * (16 / dt)
    }
    this.lastX = x
    this.lastTime = now

    this.shiftBy(-((x - startX) / width) * span, start)
  }

  /**
   * The pointer that dragged the chart let go, and it goes on by itself. Not
   * after the pointer has come to rest: then it is where it was put.
   */
  letGo(now: number): void {
    if (
      now - this.lastTime < REST_MS &&
      Math.abs(this.speed) > THROW_SPEED &&
      this.host.store.interaction.kineticScroll?.mouse !== false
    ) {
      this.startThrow()
    }
  }

  /** What was dragged until now does not count for a throw. */
  forgetSpeed(): void {
    this.speed = 0
  }

  /** Puts a bar in the middle. */
  scrollTo(barIndex: number, animated: boolean): void {
    const from = { ...this.viewport }
    const span = Math.max(1, from.endIndex - from.startIndex)
    const startIndex = barIndex - Math.floor(span / 2)
    const to = { startIndex, endIndex: startIndex + span }

    this.stop()
    if (!animated) {
      this.host.store.setViewport(to)
      return
    }

    const startTime = performance.now()
    const step = (): void => {
      const t = Math.min(1, (performance.now() - startTime) / SCROLL_MS)
      const eased = 1 - Math.pow(1 - t, 3)
      this.host.store.setViewport({
        startIndex: from.startIndex + (to.startIndex - from.startIndex) * eased,
        endIndex: from.endIndex + (to.endIndex - from.endIndex) * eased,
      })
      this.scrollFrame = t < 1 ? requestAnimationFrame(step) : null
    }
    this.scrollFrame = requestAnimationFrame(step)
  }

  // ── Zoom ──

  /** Shows this many bars. What is at `anchorIndex` stays at `ratio`, 0 to 1. */
  zoomTo(span: number, anchorIndex: number, ratio: number): void {
    this.host.store.setViewport(
      spanAroundAnchor(this.allowed(span), anchorIndex, ratio),
      'here',
    )
  }

  /** One turn of the wheel, `ratio` of the way across the plot. */
  zoomBy(logSpan: number, ratio: number, isNotch: boolean): void {
    this.stopThrow()
    this.stopScroll()
    // Anchor on what is under the cursor NOW, mid-glide included, so moving
    // the mouse between notches zooms about the new spot.
    const anchorIndex = anchorIndexAt(this.viewport, ratio)
    const from = this.glide?.targetSpan ?? viewportSpan(this.viewport)
    const targetSpan = this.allowed(from * Math.exp(logSpan))

    if (this.host.store.interaction.handleScale?.smoothWheel === false) {
      this.zoomTo(targetSpan, anchorIndex, ratio)
      return
    }

    const target = {
      targetSpan,
      anchorIndex,
      anchorRatio: ratio,
      tau: isNotch ? NOTCH_EASE_TAU_MS : STREAM_EASE_TAU_MS,
    }
    if (this.glide) {
      Object.assign(this.glide, target)
      return
    }
    this.glide = {
      ...target,
      lastTime: performance.now(),
      frame: requestAnimationFrame(this.stepGlide),
    }
  }

  /** The window a chart with this many bars opens with. */
  opening(barsLength: number): ChartViewport {
    const { defaultViewport, timeScale } = this.host.options()
    return viewportFromPreset(
      barsLength,
      defaultViewport ?? OPENING_PRESET,
      timeScale?.rightOffset ?? 0,
    )
  }

  /** Back to how the chart opened, at the latest bar. */
  reset(): void {
    const barsLength = this.plot.bars.length
    if (barsLength === 0) return
    this.stop()
    this.host.store.setViewport(this.opening(barsLength))
  }

  private allowed(span: number): number {
    const { timeScale } = this.host.options()
    return clampSpan(span, {
      minBars: this.host.store.performance.viewportMinBars,
      plotWidth: this.plot.width,
      minBarSpacing: timeScale?.minBarSpacing,
      maxBarSpacing: timeScale?.maxBarSpacing,
    })
  }

  // ── By itself ──

  private startThrow(): void {
    if (this.throwFrame !== null) cancelAnimationFrame(this.throwFrame)
    let last = performance.now()
    const step = (now: number): void => {
      // Fractional bars per frame: the tail eases out instead of stepping.
      if (Math.abs(this.speed) < 0.05) {
        this.speed = 0
        this.throwFrame = null
        return
      }
      // By time and not by frame, or a 120 Hz screen would throw twice as fast.
      const frames = Math.min(4, Math.max(0, now - last) / 16)
      last = now
      this.speed *= Math.pow(0.92, frames)
      this.shiftBy(this.speed * frames)
      this.throwFrame = requestAnimationFrame(step)
    }
    this.throwFrame = requestAnimationFrame(step)
  }

  private stopThrow(): void {
    if (this.throwFrame !== null) cancelAnimationFrame(this.throwFrame)
    this.throwFrame = null
    this.speed = 0
  }

  /** One frame of the wheel zoom: ease the span, keep the anchor. */
  private readonly stepGlide = (now: number): void => {
    const { glide } = this
    if (!glide) return
    const dt = Math.min(64, Math.max(0, now - glide.lastTime))
    glide.lastTime = now

    let next = easeTowards(
      viewportSpan(this.viewport),
      glide.targetSpan,
      dt,
      glide.tau,
    )
    // Under a hundredth of a bar is under a pixel at any zoom worth having.
    const settled = Math.abs(glide.targetSpan - next) < 0.01
    if (settled) next = glide.targetSpan

    this.host.store.setViewport(
      spanAroundAnchor(next, glide.anchorIndex, glide.anchorRatio),
      'here',
    )

    if (settled) {
      this.glide = null
      return
    }
    glide.frame = requestAnimationFrame(this.stepGlide)
  }

  private stopGlide(): void {
    if (this.glide) cancelAnimationFrame(this.glide.frame)
    this.glide = null
  }

  private stopScroll(): void {
    if (this.scrollFrame !== null) cancelAnimationFrame(this.scrollFrame)
    this.scrollFrame = null
  }
}
