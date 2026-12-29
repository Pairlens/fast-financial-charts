import { throughPoints } from './shape'
import type {
  DrawingObject,
  DrawingPoint,
  DrawingShapeDefinition,
} from '../../types'

/** How a tool is used. */
export type DraftWay =
  /** A click for every point. */
  | 'clicks'
  /** Along the way of the pointer, from where it goes down to where it is let go. */
  | 'by hand'
  /** The same for a shape of the host that takes no clicks: it is pulled open. */
  | 'pull'

/** Fewer points than this are a slip of the hand. */
const FEWEST_BY_HAND = 5

/**
 * A drawing that is being made. It is not one of the drawings yet: until it is
 * finished nobody else has to know, and there is nothing to undo.
 */
export class DrawingDraft {
  readonly way: DraftWay

  /** Clicks it takes, 0 for as many as somebody wants. */
  readonly needed: number

  /** The points that are there to stay. */
  placed: Array<DrawingPoint> = []

  /** What a shape of the host became on the way of the pointer. */
  private pulled: DrawingObject

  constructor(
    /** With all of its points at the first place of the pointer. */
    private readonly base: DrawingObject,
    private readonly definition: DrawingShapeDefinition,
    /** One of the tools that come with the chart. They only need points. */
    private readonly isBuiltIn: boolean,
  ) {
    const { pointCount } = definition
    this.pulled = base
    this.needed = pointCount ?? 2
    if (isBuiltIn) this.way = pointCount === -1 ? 'by hand' : 'clicks'
    else {
      this.way =
        pointCount === undefined || pointCount === -1 ? 'pull' : 'clicks'
    }
  }

  get id(): string {
    return this.base.id
  }

  get isComplete(): boolean {
    return this.needed > 0 && this.placed.length >= this.needed
  }

  /** Whether it can end here, with the points it has. */
  get canEnd(): boolean {
    if (this.way === 'by hand') return this.placed.length >= FEWEST_BY_HAND
    if (this.way === 'pull') return this.placed.length > 0
    return this.needed === 0 ? this.placed.length > 1 : this.isComplete
  }

  place(point: DrawingPoint): void {
    this.placed.push(point)
    if (this.way !== 'pull' || this.placed.length < 2) return
    this.pulled = this.definition.onDrag?.(this.pulled, point) ?? this.pulled
  }

  /** The last point goes away again. False if there is none. */
  takeBack(): boolean {
    return this.placed.pop() !== undefined
  }

  /** What it is with the points it has, and one more if that is where one is. */
  drawingWith(aimed: DrawingPoint | null): DrawingObject {
    if (this.way === 'pull') return this.pulled
    const points = aimed ? [...this.placed, aimed] : this.placed
    if (this.isBuiltIn) return throughPoints(this.base, points)

    const { onDrag, onGhostPreview, onPointAdded } = this.definition
    const last = points.length - 1
    return points.reduce((drawing, point, index) => {
      if (index === 0) return drawing
      const next =
        aimed && index === last
          ? (onGhostPreview ?? onPointAdded)?.(drawing, point, index)
          : onPointAdded?.(drawing, point, index)
      return next ?? onDrag?.(drawing, point) ?? drawing
    }, this.base)
  }
}
