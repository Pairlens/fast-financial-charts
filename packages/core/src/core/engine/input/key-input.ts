import type { DrawingEditor } from '../drawing-editor'
import type { DrawingHistory } from '../drawing-history'
import type { ChartHost } from '../chart-host'
import type { Plot } from '../plot'
import type { PointerInput } from './pointer-input'

/** Somebody writes there, and an "h" is an "h". */
const isEditable = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

export type KeyInputParts = {
  host: ChartHost
  plot: Plot
  editor: DrawingEditor
  history: DrawingHistory
  pointer: PointerInput
}

/** The shortcuts of the chart that has the keyboard. */
export const createKeyInput = ({
  host,
  plot,
  editor,
  history,
  pointer,
}: KeyInputParts) => {
  return (event: KeyboardEvent): void => {
    if (isEditable(event.composedPath?.()[0] ?? event.target)) return

    const key = event.key.toLowerCase()
    const isCommand = event.metaKey || event.ctrlKey
    const isRedo = key === 'y' || (key === 'z' && event.shiftKey)
    if (isCommand && (isRedo || key === 'z')) {
      event.preventDefault()
      if (isRedo) history.redo()
      else history.undo()
      return
    }

    switch (key) {
      // With Cmd or Ctrl these belong to the browser: find, history, address.
      case 'l':
        if (!isCommand) editor.toggleLocked()
        return
      case 'h':
        if (!isCommand) editor.toggleVisible()
        return
      case 'f':
        if (!isCommand) plot.fitPrices()
        return
      case 'delete':
      case 'backspace':
        editor.removeSelected()
        return
      case 'escape':
        host.store.setSelectedDrawingId(null)
        pointer.cancel()
    }
  }
}
