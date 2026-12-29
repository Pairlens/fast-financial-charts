import {
  hasKeyboard,
  joinKeyboard,
  leaveKeyboard,
  takeKeyboard,
} from '../keyboard-owner'
import { createKeyInput } from './key-input'
import { PagePlace } from './page-place'
import { PointerInput } from './pointer-input'
import { TouchInput } from './touch-input'
import { createWheelInput } from './wheel-input'
import type { DrawingHistory } from '../drawing-history'
import type { PointerInputParts } from './pointer-input'

type Listener = [
  target: EventTarget,
  type: string,
  listener: (event: never) => void,
  options?: AddEventListenerOptions,
]

/** Everything a hand can do to a chart: pointer, fingers, wheel and keys. */
export class ChartInput {
  readonly pointer: PointerInput

  readonly place: PagePlace

  private readonly listeners: Array<Listener>

  constructor(
    private readonly parts: Omit<PointerInputParts, 'place'> & {
      history: DrawingHistory
    },
  ) {
    const { host, plot, motion, canvas } = parts
    this.place = new PagePlace(canvas)
    this.pointer = new PointerInput({ ...parts, place: this.place })
    const { pointer, place } = this
    const touch = new TouchInput(host, plot, motion, pointer, place)
    const onWheel = createWheelInput(host, plot, motion, place)
    const onKey = createKeyInput({ ...parts, pointer })

    const active = { passive: false }
    this.listeners = [
      [canvas, 'pointerenter', this.enter],
      [canvas, 'pointermove', pointer.onMove],
      [
        canvas,
        'pointerdown',
        (event: PointerEvent) => {
          motion.stop()
          this.enter()
          pointer.onDown(event)
        },
      ],
      [canvas, 'pointerup', pointer.onUp],
      [canvas, 'pointerleave', pointer.onLeave],
      [canvas, 'pointercancel', pointer.onLeave],
      [canvas, 'wheel', onWheel, active],
      [canvas, 'contextmenu', pointer.onContextMenu],
      [canvas, 'touchstart', touch.onStart, active],
      [canvas, 'touchmove', touch.onMove, active],
      [canvas, 'touchend', touch.onEnd],
      [canvas, 'touchcancel', touch.onEnd],
      [
        window,
        'keydown',
        (event: KeyboardEvent) => {
          if (!hasKeyboard(this)) return
          pointer.onKeys(event)
          if (this.hasShortcuts) onKey(event)
        },
      ],
      [window, 'keyup', pointer.onKeys],
      [window, 'scroll', place.forget, { capture: true, passive: true }],
    ]
    for (const [target, type, listener, options] of this.listeners) {
      target.addEventListener(type, listener as EventListener, options)
    }
    joinKeyboard(this)
  }

  dispose(): void {
    for (const [target, type, listener, options] of this.listeners) {
      target.removeEventListener(type, listener as EventListener, options)
    }
    leaveKeyboard(this)
  }

  private get hasShortcuts(): boolean {
    return this.parts.host.store.interaction.keyboardShortcuts
  }

  /** The pointer came to this chart, and the keyboard goes with it. */
  private readonly enter = (): void => {
    this.place.forget()
    if (this.hasShortcuts) takeKeyboard(this)
  }
}
