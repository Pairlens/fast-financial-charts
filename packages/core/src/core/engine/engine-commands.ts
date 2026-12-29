import type { ChartCommand, ChartCommandResult } from '../../types'
import type { ChartEngine } from './chart-engine'

const done = (result: unknown): ChartCommandResult => ({ ok: true, result })

const failed = (error: string): ChartCommandResult => ({ ok: false, error })

/**
 * The commands that are a method of the engine under another name. Null for
 * the rest: those change the store, and the command bus knows them.
 */
export const runEngineCommand = (
  engine: ChartEngine,
  command: ChartCommand,
): ChartCommandResult | null => {
  switch (command.type) {
    // ── Data ──
    case 'applyTick':
      engine.applyTick(command.payload)
      return done({ applied: 1 })
    case 'applyTicks':
      engine.applyTicks(command.payload.updates)
      return done({ applied: command.payload.updates.length })
    case 'appendBar':
      engine.appendBar(command.payload)
      return done({ appended: true })
    case 'replaceSeries':
      engine.setSeries(command.payload)
      return done({ replaced: command.payload.series.length })
    case 'popBars': {
      const { count, seriesId } = command.payload
      return done({ removed: engine.pop(count, seriesId) })
    }
    case 'setQuoteLines':
      engine.setQuoteLines(command.payload)
      return done({ visible: command.payload !== null })
    case 'getData': {
      const { seriesId, offset = 0, limit } = command.payload ?? {}
      const all = engine.data(seriesId)
      const bars =
        offset > 0 || limit !== undefined
          ? all.slice(offset, limit === undefined ? undefined : offset + limit)
          : all
      return done({ bars, total: all.length, count: bars.length, offset })
    }
    case 'getDataByIndex': {
      const { index, seriesId } = command.payload
      return done({ bar: engine.dataByIndex(index, seriesId) })
    }
    case 'getSeriesOrder':
      return done({ order: engine.seriesOrder() })
    case 'setSeriesOrder':
      engine.setSeriesOrder(command.payload.orderedIds)
      return done({ order: command.payload.orderedIds })

    // ── Where things are ──
    case 'fitContent':
      engine.fitContent()
      return done({ fitted: true })
    case 'scrollToPosition': {
      const { barIndex, animated } = command.payload
      engine.scrollToPosition(barIndex, animated)
      return done({ scrolledTo: barIndex })
    }
    case 'priceToCoordinate': {
      const { price } = command.payload
      return done({ price, y: engine.priceToCoordinate(price) })
    }
    case 'coordinateToPrice': {
      const { y } = command.payload
      return done({ y, price: engine.coordinateToPrice(y) })
    }
    case 'timeToCoordinate': {
      const { ts } = command.payload
      return done({ ts, x: engine.timeToCoordinate(ts) })
    }
    case 'coordinateToTime': {
      const { x } = command.payload
      return done({ x, ts: engine.coordinateToTime(x) })
    }
    case 'takeScreenshot':
      return done(engine.takeScreenshot(command.payload))

    // ── Panes ──
    case 'addPane':
      return done({ paneId: engine.addPane(command.payload) })
    case 'removePane':
      return done({ removed: engine.removePane(command.payload.id) })
    case 'swapPanes': {
      const { paneId1, paneId2 } = command.payload
      return done({ swapped: engine.swapPanes(paneId1, paneId2) })
    }
    case 'updatePane': {
      const { id, patch } = command.payload
      return done({ updated: engine.updatePane(id, patch) })
    }
    case 'getPaneLayout':
      return done(engine.getPaneLayout())

    // ── Drawings ──
    case 'selectDrawing':
      engine.drawings.select(command.payload.id)
      return done({ selected: engine.drawings.selected?.id ?? null })
    case 'duplicateDrawing': {
      const { id } = command.payload
      const drawing = engine.drawings.duplicate(id)
      return drawing ? done(drawing) : failed(`Drawing ${id} not found`)
    }
    case 'arrangeDrawings':
      engine.drawings.arrange(command.payload)
      return done(engine.drawings.layers)
    case 'stepDrawing': {
      const { id, to } = command.payload
      engine.drawings.step(id, to)
      return done(engine.drawings.layers)
    }
    case 'previewArrangement':
      engine.drawings.showArranged(command.payload)
      return done({ shown: command.payload !== null })
    case 'previewDrawing':
      engine.drawings.showGhost(command.payload)
      return done({ shown: command.payload !== null })
    case 'highlightDrawing':
      engine.drawings.showHovered(command.payload.id)
      return done({ highlighted: command.payload.id })
    case 'showPartDrawn': {
      const { id, share } = command.payload
      return done({ pen: engine.showPartDrawn(id, share) })
    }
    case 'writeInDrawing':
      engine.drawings.showWriting(command.payload.id)
      return done({ writing: command.payload.id })
    case 'getDrawingPlace':
      return done(engine.drawings.placeOf(command.payload.id))
    case 'findDrawingRoom':
      return done(engine.drawings.roomBeside(command.payload))
    case 'aimDrawing': {
      const { maker } = engine.drawings
      if (command.payload) maker.aim(command.payload.x, command.payload.y)
      else maker.leave()
      return done(maker.placing)
    }
    case 'placeDrawingPoint': {
      const { maker } = engine.drawings
      maker.placeAt(command.payload.x, command.payload.y)
      return done(maker.placing)
    }
    case 'takeBackDrawingPoint':
      return done({ tookBack: engine.drawings.maker.takeBack() })
    case 'finishDrawing':
      return done({ finished: engine.drawings.maker.finish() })
    case 'dropDrawing':
      return done({ dropped: engine.drawings.maker.drop() })

    // ── What the host draws itself ──
    case 'addPrimitive':
      return done({ id: engine.addPrimitive(command.payload) })
    case 'removePrimitive':
      return done({ removed: engine.removePrimitive(command.payload.id) })
    case 'listPrimitives':
      return done({ primitives: engine.listPrimitives() })
    case 'addCustomSeries':
      return done({ id: engine.addCustomSeries(command.payload) })
    case 'removeCustomSeries':
      return done({ removed: engine.removeCustomSeries(command.payload.id) })
    case 'updateCustomSeriesData': {
      const { id, bars } = command.payload
      return done({ updated: engine.updateCustomSeriesData(id, bars) })
    }
    case 'listCustomSeries':
      return done({ series: engine.listCustomSeries() })

    default:
      return null
  }
}
