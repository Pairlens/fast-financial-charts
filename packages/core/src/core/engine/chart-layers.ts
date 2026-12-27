import {
  clearWebGL,
  createWebGLContext,
  releaseWebGLContext,
  resizeWebGLCanvas,
} from '../render/webgl/context'
import type { ScreenshotOptions } from '../../types'
import type { WebGLContext } from '../render/webgl/context'
import type { ChartLayout } from './plot'

export type ChartEngineElements = {
  container: HTMLElement
  gridCanvas: HTMLCanvasElement
  mainCanvas: HTMLCanvasElement
  overlayCanvas: HTMLCanvasElement
  uiCanvas: HTMLCanvasElement
  indicatorCanvas: HTMLCanvasElement
  indicatorUiCanvas: HTMLCanvasElement
  indicatorContainer: HTMLElement
}

const context2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('This chart needs a 2D canvas, which this browser has not got')
  }
  return context
}

/** The canvases of a chart, from the ground up. */
export class ChartLayers {
  /** Background, grid lines and what lies behind the candles. */
  readonly grid: CanvasRenderingContext2D

  /** Candles and volume. Transparent, so the grid shows through. */
  readonly webgl: WebGLContext

  /** Labels, the price axis, indicators, markers and drawings. */
  readonly overlay: CanvasRenderingContext2D

  /** The crosshair, which moves the most and costs the least. */
  readonly ui: CanvasRenderingContext2D

  /** The panes below the chart, and their crosshair. */
  readonly indicators: CanvasRenderingContext2D

  readonly indicatorUi: CanvasRenderingContext2D

  constructor(
    private readonly elements: ChartEngineElements,
    enableHiDpi: boolean,
  ) {
    this.webgl = createWebGLContext(elements.mainCanvas, enableHiDpi)
    this.grid = context2d(elements.gridCanvas)
    this.overlay = context2d(elements.overlayCanvas)
    this.ui = context2d(elements.uiCanvas)
    this.indicators = context2d(elements.indicatorCanvas)
    this.indicatorUi = context2d(elements.indicatorUiCanvas)
  }

  /** Sizing a canvas empties it: only when something changed. */
  resize(
    { width, mainHeight, indicatorHeight }: ChartLayout,
    hasIndicatorPane: boolean,
  ): void {
    const { dpr } = this.webgl
    resizeWebGLCanvas(this.webgl, width, mainHeight)

    const paneHeight = Math.max(1, indicatorHeight)
    const sizes: Array<[CanvasRenderingContext2D, number]> = [
      [this.grid, mainHeight],
      [this.overlay, mainHeight],
      [this.ui, mainHeight],
      [this.indicators, paneHeight],
      [this.indicatorUi, paneHeight],
    ]
    for (const [context, height] of sizes) {
      const { canvas } = context
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const { style } = this.elements.indicatorContainer
    style.height = `${indicatorHeight}px`
    style.display = hasIndicatorPane ? 'block' : 'none'
  }

  /** Without a series there is nothing to show, the last picture included. */
  clear({ width, mainHeight, indicatorHeight }: ChartLayout): void {
    clearWebGL(this.webgl, [0, 0, 0, 0])
    this.grid.clearRect(0, 0, width, mainHeight)
    this.overlay.clearRect(0, 0, width, mainHeight)
    this.ui.clearRect(0, 0, width, mainHeight)
    this.indicators.clearRect(0, 0, width, indicatorHeight)
    this.indicatorUi.clearRect(0, 0, width, indicatorHeight)
  }

  /**
   * All layers in one picture. The one of the candles forgets what is on it as
   * soon as it was on screen, so it has to be drawn right before this.
   */
  picture(
    { width, mainHeight, indicatorHeight }: ChartLayout,
    options?: ScreenshotOptions,
  ): string {
    const { dpr } = this.webgl
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.floor(width * dpr))
    canvas.height = Math.max(
      1,
      Math.floor((mainHeight + indicatorHeight) * dpr),
    )
    const context = canvas.getContext('2d')
    if (!context) return ''

    const withOverlays = options?.includeOverlays !== false
    context.drawImage(this.elements.gridCanvas, 0, 0)
    context.drawImage(this.elements.mainCanvas, 0, 0)
    if (withOverlays) context.drawImage(this.elements.overlayCanvas, 0, 0)
    if (options?.includeCrosshair !== false) {
      context.drawImage(this.elements.uiCanvas, 0, 0)
    }
    if (withOverlays && indicatorHeight > 0) {
      context.drawImage(
        this.elements.indicatorCanvas,
        0,
        Math.floor(mainHeight * dpr),
      )
    }
    return canvas.toDataURL('image/png')
  }

  dispose(): void {
    releaseWebGLContext(this.webgl)
  }
}
