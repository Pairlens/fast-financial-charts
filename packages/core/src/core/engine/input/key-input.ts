import type { DrawingEditor } from '../drawing-editor'
import type { DrawingHistory } from '../drawing-history'
import type { Plot } from '../plot'
import type { PointerInput } from './pointer-input'

/** Somebody writes there, and an "h" is an "h". */
const isEditable = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

export type KeyInputParts = {
  plot: Plot
  editor: DrawingEditor
  history: DrawingHistory
  pointer: PointerInput
}

/** The shortcuts of the chart that has the keyboard. */
export const createKeyInput = ({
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

    // With Cmd or Ctrl the letters belong to the browser: find, history,
    // address. With Alt they belong to whoever is around the chart.
    const isPlain = !isCommand && !event.altKey
    const { maker, selected } = editor
    let isUsed = false
    switch (key) {
      case 'l':
        if (isPlain) editor.toggleLocked()
        return
      case 'h':
        if (isPlain) editor.toggleVisible()
        return
      case 'f':
        if (isPlain) plot.fitPrices()
        return
      case 'delete':
        editor.removeSelected()
        return
      case 'backspace':
        isUsed = maker.takeBack() || editor.removeSelected()
        break
      case 'enter':
        isUsed = maker.finish()
        break
      case ']':
      case '[':
        if (isCommand || !selected) return
        editor.step(selected.id, key === ']' ? 'front' : 'back')
        isUsed = true
        break
      case 'arrowup':
      case 'arrowdown':
        if (!event.altKey || isCommand || !selected) return
        editor.step(selected.id, key === 'arrowup' ? 'forward' : 'backward')
        isUsed = true
        break
      case 'escape':
        // One thing after the other: a host that has its own Escape can see
        // whether this one was taken.
        isUsed = pointer.cancel()
    }
    if (isUsed) event.preventDefault()
  }
}
