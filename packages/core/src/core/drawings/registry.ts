import { BUILT_IN_TOOLS } from './built-in'
import { Pen } from './figure'
import { distanceToFigure } from './hit-test'
import { DEFAULT_DRAWING_LINE_WIDTH } from './models'
import { paintPlainFigure } from './paint'
import { resizeDrawing, shiftDrawing, throughPoints } from './shape'
import { createDrawingWriter } from './writer'
import type { BuiltInTool } from './built-in'
import type { DrawingFigure, FigureView } from './figure'
import type {
  ChartBar,
  DrawingCreateContext,
  DrawingObject,
  DrawingPoint,
  DrawingShapeDefinition,
  DrawingToolType,
  PathShapePreset,
} from '../../types'

/** This close to a line takes hold of it, in pixels. */
export const LINE_REACH = 7

/** A definition of ours says what it looks like, and the chart paints it. */
export type FigureDefinition = DrawingShapeDefinition & {
  figure?: (drawing: DrawingObject, view: FigureView) => DrawingFigure
}

type AnyTool = {
  points: number
  color: string
  lineWidth?: number
  extras?: Partial<DrawingObject>
  draw: (pen: Pen, drawing: DrawingObject) => void
}

/** Somebody who only knows a scale has a plot without an end. */
const ENDLESS = 100_000

const viewOf = (
  toX: (ts: number) => number,
  toY: (price: number) => number,
  bars: Array<ChartBar> = [],
  width = ENDLESS,
  height = ENDLESS,
): FigureView => ({
  bars,
  width,
  height,
  toX,
  toY,
  writer: createDrawingWriter({ bars }),
  isSelected: true,
})

/** As many points as the drawing needs, all of them at the first. */
const firstPoints = (
  count: number,
  point: DrawingPoint,
): Array<DrawingPoint> => {
  if (count === -1 || count === 1) return [point]
  return count === 3 ? [point, point, point] : [point, point]
}

const createWith =
  (type: BuiltInTool, tool: AnyTool) =>
  ({ id, point, seriesId, meta }: DrawingCreateContext): DrawingObject => {
    const drawing = {
      ...tool.extras,
      id,
      type,
      color: tool.color,
      lineWidth: tool.lineWidth ?? DEFAULT_DRAWING_LINE_WIDTH,
      visible: true,
      seriesId,
      ...(type === 'path' && {
        preset: (meta?.preset as PathShapePreset | undefined) ?? 'triangle',
      }),
    } as unknown as DrawingObject
    return throughPoints(drawing, firstPoints(tool.points, point))
  }

const define = (type: BuiltInTool, tool: AnyTool): FigureDefinition => {
  const figure = (drawing: DrawingObject, view: FigureView): DrawingFigure => {
    const pen = new Pen(view, drawing)
    tool.draw(pen, drawing)
    return pen.figure
  }
  return {
    type,
    pointCount: tool.points,
    figure,
    createDefault: createWith(type, tool),
    hitTest: ({ drawing, x, y, bars, toX, toY }) => {
      const distance = distanceToFigure(
        figure(drawing, viewOf(toX, toY, bars)),
        { x, y },
      )
      return distance <= LINE_REACH ? { drawingId: drawing.id, distance } : null
    },
    render: ({ ctx, drawing, bars, toX, toY, width, height }) =>
      paintPlainFigure(
        ctx,
        figure(drawing, viewOf(toX, toY, bars, width, height)),
        drawing,
      ),
    getHandles: (drawing, toX, toY) =>
      figure(drawing, viewOf(toX, toY)).handles,
    onShift: shiftDrawing,
    onHandleResize: resizeDrawing,
  }
}

export class DrawingRegistry {
  private readonly shapes = new Map<DrawingToolType, FigureDefinition>()
  private allCache: Array<DrawingShapeDefinition> | null = null

  register(definition: DrawingShapeDefinition): void {
    this.shapes.set(definition.type, definition)
    this.allCache = null
  }

  get(type: DrawingToolType): DrawingShapeDefinition | undefined {
    return this.shapes.get(type)
  }

  /** What a drawing looks like, if its definition says so in figures. */
  figureOf(drawing: DrawingObject, view: FigureView): DrawingFigure | null {
    return this.shapes.get(drawing.type)?.figure?.(drawing, view) ?? null
  }

  all(): Array<DrawingShapeDefinition> {
    if (!this.allCache) {
      this.allCache = Array.from(this.shapes.values())
    }
    return this.allCache
  }

  registerDefaults(): void {
    for (const [type, tool] of Object.entries(BUILT_IN_TOOLS)) {
      this.register(define(type as BuiltInTool, tool as unknown as AnyTool))
    }
  }
}

export const createDefaultDrawingRegistry = (): DrawingRegistry => {
  const registry = new DrawingRegistry()
  registry.registerDefaults()
  return registry
}
