import { diffOptions } from '../core/options/diff-options'
import { DepthChartEngine } from './engine'
import type { DepthChartHandle, DepthChartOptions } from './types'

/**
 * Puts the depth of an order book into an element, which it fills: give that a
 * width and a height.
 */
export const createDepthChart = (
  host: HTMLElement,
  options: DepthChartOptions,
): DepthChartHandle => {
  const container = document.createElement('div')
  container.dataset.depthChart = ''
  Object.assign(container.style, {
    position: 'relative',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  })
  host.append(container)
  const engine = new DepthChartEngine(container)

  let isThere = true
  const setOptions = (given: Partial<DepthChartOptions>): void => {
    if (!isThere) return
    if ('onHover' in given) engine.onHover = given.onHover
    if ('theme' in given) engine.setTheme(given.theme)
    if (given.data) engine.setData(given.data)
  }
  setOptions(options)

  let synced = options
  return {
    setOptions,
    sync: (all) => {
      const patch = diffOptions(synced, all)
      synced = all
      if (patch) setOptions(patch)
    },
    destroy: () => {
      isThere = false
      engine.destroy()
      container.remove()
    },
  }
}
