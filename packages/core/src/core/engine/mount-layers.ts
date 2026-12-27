import type { ChartEngineElements } from './chart-layers'

type Layer = {
  /** Also in the page as `data-chart-layer`, for tests and screenshots. */
  name: string
  zIndex?: number
  /** Whether the pointer goes through to what is below. */
  isGlass?: boolean
}

const addCanvas = (
  parent: HTMLElement,
  { name, zIndex, isGlass = true }: Layer,
): HTMLCanvasElement => {
  const canvas = document.createElement('canvas')
  canvas.dataset.chartLayer = name
  Object.assign(canvas.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    zIndex: zIndex === undefined ? '' : `${zIndex}`,
    pointerEvents: isGlass ? 'none' : '',
  })
  parent.append(canvas)
  return canvas
}

/** Puts the canvases of a chart into an element that belongs to the host. */
export const mountLayers = (
  host: HTMLElement,
): { elements: ChartEngineElements; remove: () => void } => {
  const container = document.createElement('div')
  container.dataset.chart = ''
  Object.assign(container.style, {
    position: 'relative',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    userSelect: 'none',
    // The numbers below are for the canvases among themselves.
    isolation: 'isolate',
  })

  const gridCanvas = addCanvas(container, { name: 'grid', zIndex: 5 })
  const mainCanvas = addCanvas(container, {
    name: 'candles',
    zIndex: 10,
    isGlass: false,
  })
  const overlayCanvas = addCanvas(container, { name: 'overlay', zIndex: 20 })
  const uiCanvas = addCanvas(container, {
    name: 'crosshair',
    zIndex: 30,
    isGlass: false,
  })

  const indicatorContainer = document.createElement('div')
  indicatorContainer.dataset.chartPanes = ''
  Object.assign(indicatorContainer.style, {
    position: 'absolute',
    left: '0',
    right: '0',
    bottom: '0',
    zIndex: '15',
    overflow: 'hidden',
  })
  container.append(indicatorContainer)

  const elements: ChartEngineElements = {
    container,
    gridCanvas,
    mainCanvas,
    overlayCanvas,
    uiCanvas,
    indicatorContainer,
    indicatorCanvas: addCanvas(indicatorContainer, { name: 'panes' }),
    indicatorUiCanvas: addCanvas(indicatorContainer, {
      name: 'panes-crosshair',
    }),
  }
  host.append(container)
  return { elements, remove: () => container.remove() }
}
