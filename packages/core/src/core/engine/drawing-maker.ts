import { DrawingDraft } from '../drawings/draft'
import { isBuiltInTool } from '../drawings/built-in'
import { DirtyFlags } from './dirty-flags'
import { NO_KEYS } from './drawing-aim'
import type {
  DrawingObject,
  DrawingPlacing,
  DrawingPoint,
  DrawingShapeDefinition,
  DrawingToolType,
} from '../../types'
import type { Place } from '../drawings/path'
import type { ChartHost } from './chart-host'
import type { Aim, DrawingAim, HeldKeys } from './drawing-aim'
import type { DrawingScene } from './drawing-scene'

/** Who pulls this far after the first press draws both points in one go. */
const PULLED = 12

/** A line drawn by hand has a point this often, in pixels. */
const STEP_BY_HAND = 2.5

type Press = Place & {
  /** The first point went down with it. */
  isFirst: boolean
}

type Pointer = Place & { keys: HeldKeys }

/**
 * The tool in hand. Every tool works the same: a click for each point, with the
 * drawing already there on the way to the next one. Whoever would rather pull
 * can do that too.
 */
export class DrawingMaker {
  private draft: DrawingDraft | null = null

  private draftTool: DrawingToolType | null = null

  /** Where the next point would go. */
  private aimed: Aim | null = null

  private pointer: Pointer | null = null

  private press: Press | null = null

  /** Was told the last time. */
  private wasPlacing = false

  constructor(
    private readonly host: ChartHost,
    private readonly scene: DrawingScene,
    private readonly aiming: DrawingAim,
    /** A finished one, for the chart to keep. */
    private readonly onFinish: (drawing: DrawingObject) => void,
  ) {}

  /** What is in hand, if that is a tool one can draw with. */
  private get definition(): DrawingShapeDefinition | null {
    const { activeTool } = this.host.store.getStateRef()
    if (!activeTool || activeTool === 'select') return null
    return this.scene.registry.get(activeTool) ?? null
  }

  get hasTool(): boolean {
    return this.definition !== null
  }

  get hasDraft(): boolean {
    this.forgetOther()
    return this.draft !== null
  }

  /** The drawing as it would be with a click here, and its points so far. */
  get inHand(): {
    drawing: DrawingObject
    placed: Array<DrawingPoint>
  } | null {
    const { draft } = this
    if (!draft || draft.placed.length === 0) return null
    return {
      drawing: draft.drawingWith(this.aimed?.point ?? null),
      placed: draft.way === 'clicks' ? draft.placed : [],
    }
  }

  /** What takes one click is there before it, to see where it goes. */
  get ghost(): DrawingObject | null {
    const { aimed, definition, draft } = this
    if (!aimed || definition?.pointCount !== 1) return null
    if (draft) return draft.drawingWith(aimed.point)
    // Words nobody has written yet say nothing.
    if (definition.type === 'text') return null
    return this.create(definition, aimed.point)
  }

  /** The place a magnet holds on to. */
  get caught(): (Place & { color: string }) | null {
    const { aimed, definition } = this
    if (!aimed?.caught || !definition) return null
    const { x, y, point } = aimed
    return { x, y, color: this.create(definition, point).color }
  }

  get placing(): DrawingPlacing | null {
    const { aimed, definition, draft, pointer, press } = this
    if (!definition || !pointer || (!aimed && !draft)) return null
    const point = aimed?.point ?? draft?.placed.at(-1)
    return {
      tool: definition.type,
      placed: draft?.placed.length ?? 0,
      needed: definition.pointCount ?? 2,
      x: pointer.x,
      y: pointer.y,
      price: point?.price ?? 0,
      ts: point?.ts ?? 0,
      caught: aimed?.caught ?? null,
      isStraight: aimed?.isStraight ?? false,
      isPressed: press !== null,
    }
  }

  // ── With the pointer ──

  /** The pointer is here now. Answers with where a point would go. */
  aim(x: number, y: number, keys: HeldKeys = NO_KEYS): Place {
    this.forgetOther()
    const { definition, draft, press } = this
    this.pointer = { x, y, keys }
    if (!definition) return { x, y }

    const aimed = this.aiming.at({
      x,
      y,
      keys,
      from: definition.type === 'measure' ? null : draft?.placed.at(-1),
      isFree: definition.pointCount === -1,
    })
    this.aimed = aimed
    if (press && draft && draft.way !== 'clicks') {
      if (
        draft.way === 'pull' ||
        Math.hypot(x - press.x, y - press.y) > STEP_BY_HAND
      ) {
        draft.place(aimed.point)
        this.press = { ...press, x, y }
      }
    }
    this.redraw()
    return { x: aimed.x, y: aimed.y }
  }

  /** The pointer goes down. */
  down(x: number, y: number, keys: HeldKeys = NO_KEYS): void {
    this.aim(x, y, keys)
    const { aimed, definition } = this
    if (!aimed || !definition) return

    if (this.draft) {
      this.press = { x, y, isFirst: false }
      this.redraw()
      return
    }
    this.draft = new DrawingDraft(
      this.create(definition, aimed.point),
      definition,
      isBuiltInTool(definition.type),
    )
    this.draftTool = definition.type
    // With one point there is still time to look for the place.
    const isFirst = definition.pointCount !== 1
    if (isFirst) this.draft.place(aimed.point)
    this.press = { x, y, isFirst }
    this.redraw()
  }

  /** And up again: that is when a point stays where it is. */
  up(x: number, y: number, keys: HeldKeys = NO_KEYS): void {
    const { press } = this
    if (!press) return
    this.aim(x, y, keys)
    this.press = null
    const { aimed, draft } = this
    if (!aimed || !draft) return

    if (draft.way !== 'clicks') {
      if (draft.canEnd) this.finish()
      else this.drop()
      return
    }
    if (press.isFirst && Math.hypot(x - press.x, y - press.y) <= PULLED) {
      this.redraw()
      return
    }
    this.placeAimed(draft, aimed)
  }

  /** The pointer is gone, and with it the point that followed it. */
  leave(): void {
    const { draft, press } = this
    this.press = null
    this.aimed = null
    if (draft && press && draft.way !== 'clicks' && draft.canEnd) {
      this.finish()
    } else if (draft && (draft.way !== 'clicks' || draft.placed.length === 0)) {
      this.drop()
    }
    this.redraw()
  }

  /** The pointer is on an axis, where no point can go. */
  lookAway(): void {
    if (!this.aimed) return
    this.aimed = null
    this.redraw()
  }

  /** It was no press after all: a second finger came down. */
  forgetPress(): void {
    const { draft, press } = this
    if (!press) return
    this.press = null
    this.aimed = null
    if (draft && (press.isFirst || draft.placed.length === 0)) this.drop()
    this.redraw()
  }

  /**
   * Shift or Alt went down or up, and the pointer did not move. Answers with
   * where a point would go now, if that changes anything.
   */
  changeKeys(keys: HeldKeys): Place | null {
    const { aimed, pointer } = this
    if (!aimed || !pointer) return null
    if (pointer.keys.shift === keys.shift && pointer.keys.alt === keys.alt) {
      return null
    }
    return this.aim(pointer.x, pointer.y, keys)
  }

  // ── By name ──

  /** A point at a place, for a host that has its own way to say where. */
  placeAt(x: number, y: number): void {
    this.down(x, y)
    const { aimed, draft, press } = this
    this.press = null
    if (!aimed || !draft || press?.isFirst) return
    this.placeAimed(draft, aimed)
  }

  /** Enter: a drawing of as many points as one wants has enough of them. */
  finish(): boolean {
    this.forgetOther()
    const { draft } = this
    if (!draft?.canEnd) return false
    const drawing = draft.drawingWith(null)
    this.drop()
    this.onFinish(drawing)
    return true
  }

  /** The last point goes away again. False if there is none. */
  takeBack(): boolean {
    this.forgetOther()
    const { draft } = this
    if (!draft) return false
    draft.takeBack()
    if (draft.placed.length === 0) this.drop()
    this.redraw()
    return true
  }

  /** Nothing is being made any more. False if nothing was. */
  drop(): boolean {
    const hadDraft = this.draft !== null
    this.draft = null
    this.draftTool = null
    this.press = null
    this.redraw()
    return hadDraft
  }

  /** The host took another tool, or none. */
  followTool(): void {
    this.forgetOther()
    if (!this.definition) this.aimed = null
    // Another tool may take its first point by hand, or without the magnet.
    if (this.aimed && this.pointer) {
      this.aim(this.pointer.x, this.pointer.y, this.pointer.keys)
    }
    this.redraw()
  }

  /** A new drawing of a tool, in the colours somebody used last for it. */
  create(
    definition: DrawingShapeDefinition,
    point: DrawingPoint,
  ): DrawingObject {
    const { store } = this.host
    const drawing = definition.createDefault({
      id: `draw_${Math.random().toString(36).slice(2, 10)}`,
      point,
      seriesId: store.seriesStore.getPrimarySeriesRef()?.id,
      meta: store.getStateRef().activeToolMeta ?? undefined,
    })
    const known = store.drawingStyleDefaults[definition.type]
    if (!known) return drawing
    const { color, fillOpacity, lineStyle, lineWidth } = known
    return {
      ...drawing,
      ...(color !== undefined && { color }),
      ...(fillOpacity !== undefined && { fillOpacity }),
      ...(lineStyle !== undefined && { lineStyle }),
      ...(lineWidth !== undefined && { lineWidth }),
    }
  }

  private placeAimed(draft: DrawingDraft, aimed: Aim): void {
    const { placed } = draft
    const isOnLast = this.aiming.isNear(placed.at(-1), aimed)
    if (draft.needed === 0 && placed.length > 1) {
      const isOnFirst = this.aiming.isNear(placed[0], aimed)
      if (isOnFirst && placed.length > 2 && this.draftTool === 'polyline') {
        // Back where it began: a shape, and not only a line.
        draft.place(placed[0])
      }
      if (isOnFirst || isOnLast) {
        this.finish()
        return
      }
    }
    // Two clicks on one spot are a slip, and no line without a length.
    if (!isOnLast) draft.place(aimed.point)
    if (draft.isComplete) this.finish()
    else this.redraw()
  }

  /** What was begun with another tool is not gone on with. */
  private forgetOther(): void {
    if (this.draft && this.definition?.type !== this.draftTool) {
      this.draft = null
      this.draftTool = null
      this.press = null
    }
  }

  private redraw(): void {
    this.host.markDirty(DirtyFlags.OVERLAY | DirtyFlags.UI)
    this.tell()
  }

  private tell(): void {
    const { placing } = this
    if (!placing && !this.wasPlacing) return
    this.wasPlacing = placing !== null
    this.host.store.emitEvent({ type: 'drawingPlacing', payload: placing })
  }
}
