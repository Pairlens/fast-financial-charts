import { createChart } from '@pairlens/fast-financial-charts'
import type {
  Chart,
  ChartOptions,
  ChartType,
  DrawingObject,
} from '@pairlens/fast-financial-charts'

import '../../shared/style.css'
import { formatPrice, listenToTrades, loadBars } from '../../shared/market'

const PAIR = 'BTC-USD'
const bars = loadBars()

document.querySelector('#app')!.innerHTML = `
  <main>
    <div class="toolbar">
      <h1>${PAIR}</h1>
      <select aria-label="Chart type">
        <option value="candles">Candles</option>
        <option value="line">Line</option>
        <option value="area">Area</option>
      </select>
      <button id="average" aria-pressed="false">Moving average</button>
      <button id="level" aria-pressed="false">Draw a level</button>
      <button id="clear" disabled>Clear</button>
      <button id="open">Close</button>
      <output>0 drawn</output>
    </div>
    <div class="chart" style="position: relative">
      <span class="prices" data-testid="averages" style="position: absolute; left: 8px; top: 8px; z-index: 1"></span>
      <p class="prices" data-testid="prices" style="position: absolute; right: 82px; top: 8px; z-index: 1; pointer-events: none"></p>
      <div class="menu" role="menu" style="position: absolute; z-index: 2" hidden>
        <button role="menuitem" id="all">Show all bars</button>
        <button role="menuitem" id="nothing">Never mind</button>
      </div>
    </div>
  </main>`

const find = <Found extends HTMLElement>(selector: string) =>
  document.querySelector<Found>(selector)!

const place = find('.chart')
const menu = find('.menu')
const averageButton = find('#average')
const levelButton = find('#level')
const clearButton = find<HTMLButtonElement>('#clear')

// What the page knows. The chart is given it when it opens, and tells of what
// changes in it.
const options: ChartOptions = {
  series: [{ id: PAIR, bars }],
  timeframe: '1h',
  chartType: 'candles',
  indicators: [],
  drawings: [],
  // Back to the pointer after one drawing.
  interaction: { drawingToolMode: 'single-use' },
  onDrawingsChange: showDrawings,
  onActiveToolChange: (tool) => {
    levelButton.ariaPressed = String(tool === 'hline')
  },
  onContextMenu: ({ x, y }) => {
    menu.style.translate = `${x}px ${y}px`
    menu.hidden = false
  },
}

let chart: Chart | null = null
let stopTrades = () => {}

const change = (patch: Partial<ChartOptions>) => {
  Object.assign(options, patch)
  chart?.setOptions(patch)
}

function showDrawings(drawings: Array<DrawingObject>) {
  options.drawings = drawings
  clearButton.disabled = drawings.length === 0
  find('output').textContent = `${drawings.length} drawn`
}

const open = () => {
  const made = createChart(place, options)
  const showPrices = () => {
    const bar = made.hud.get().hoveredBar
    find('[data-testid=prices]').textContent = bar
      ? `O ${formatPrice(bar.open)}  C ${formatPrice(bar.close)}`
      : 'Move over the chart'
  }
  const showCount = () => {
    const { indicators } = made.state.get()
    find('[data-testid=averages]').textContent =
      `${indicators.length} indicators`
  }
  made.hud.subscribe(showPrices)
  made.state.subscribe(showCount)
  showPrices()
  showCount()
  stopTrades = listenToTrades(PAIR, bars.at(-1)!.close, made.applyTick)
  chart = made
}

const close = () => {
  stopTrades()
  chart?.destroy()
  chart = null
}

find<HTMLSelectElement>('select').addEventListener('change', (event) => {
  const { value } = event.target as HTMLSelectElement
  change({ chartType: value as ChartType })
})
averageButton.addEventListener('click', () => {
  const isOn = averageButton.ariaPressed !== 'true'
  averageButton.ariaPressed = String(isOn)
  change({
    indicators: isOn
      ? [{ type: 'EMA', seriesId: PAIR, params: { period: 20 } }]
      : [],
  })
})
levelButton.addEventListener('click', () => {
  levelButton.ariaPressed = 'true'
  chart?.setOptions({ activeTool: 'hline' })
})
clearButton.addEventListener('click', () => {
  showDrawings([])
  change({ drawings: [] })
})
find('#open').addEventListener('click', () => {
  if (chart) close()
  else open()
  find('#open').textContent = chart ? 'Close' : 'Open'
})
find('#all').addEventListener('click', () => chart?.fitContent())
menu.addEventListener('click', () => {
  menu.hidden = true
})
document.addEventListener('pointerdown', (event) => {
  if (!menu.contains(event.target as Node)) menu.hidden = true
})
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') menu.hidden = true
})

open()
