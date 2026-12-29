import { cloneDrawings } from '../drawings/clone'
import type { DrawingObject } from '../../types'
import type { ChartStore } from './chart-store'

const STEPS_KEPT = 200

/** Undo and redo for the drawings. */
export class DrawingHistory {
  private readonly past: Array<Array<DrawingObject>> = []

  private readonly future: Array<Array<DrawingObject>> = []

  /** The drawings as they are, to go into the past with the next change. */
  private present: Array<DrawingObject>

  /** The change that comes in is one of ours. */
  private isTravelling = false

  /** While somebody drags, the many small changes are one step. */
  private drag: { hasChanged: boolean } | null = null

  constructor(private readonly store: ChartStore) {
    this.present = cloneDrawings(store.getStateRef().drawings)
  }

  get canUndo(): boolean {
    return this.past.length > 0
  }

  get canRedo(): boolean {
    return this.future.length > 0
  }

  /** Every change of the drawings goes through here. */
  record(drawings: Array<DrawingObject>): void {
    if (this.drag) {
      if (!this.drag.hasChanged) this.remember()
      this.drag.hasChanged = true
      return
    }
    // The store may tell of one change more than once.
    if (!this.isTravelling && this.past.at(-1) !== this.present) this.remember()
    this.present = cloneDrawings(drawings)
  }

  /** Until the drag ends all of it is one step: undo goes back to before it. */
  beginDrag(): void {
    this.drag = { hasChanged: false }
  }

  endDrag(): void {
    if (!this.drag) return
    this.drag = null
    this.present = cloneDrawings(this.store.getStateRef().drawings)
  }

  undo(): void {
    this.travel(this.past, this.future)
  }

  redo(): void {
    this.travel(this.future, this.past)
  }

  /**
   * Forgets everything and starts from the drawings as they are. For when all
   * of them are replaced, like on another symbol: undo must not bring back
   * those of the one before.
   */
  reset(): void {
    this.past.length = 0
    this.future.length = 0
    this.present = cloneDrawings(this.store.getStateRef().drawings)
  }

  private remember(): void {
    this.past.push(this.present)
    if (this.past.length > STEPS_KEPT) this.past.shift()
    this.future.length = 0
  }

  private travel(
    from: Array<Array<DrawingObject>>,
    to: Array<Array<DrawingObject>>,
  ): void {
    const drawings = from.pop()
    if (!drawings) return
    to.push(cloneDrawings(this.store.getStateRef().drawings))
    this.isTravelling = true
    this.store.setDrawings(drawings)
    this.isTravelling = false
  }
}
