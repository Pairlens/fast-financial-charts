import { lineThrough } from '../path'
import type { Pen, Spot } from '../figure'

export const drawText = (
  pen: Pen,
  a: Spot,
  content: string,
  size?: number,
): void => {
  // The words are taken hold of themselves: a handle would stand on them.
  pen.words(a, content, { look: 'words', size })
}

export const drawCallout = (
  pen: Pen,
  a: Spot,
  b: Spot,
  content: string,
): void => {
  const isRight = b.x >= a.x
  const isAbove = b.y <= a.y
  pen.line(
    lineThrough(a, {
      x: b.x + (isRight ? 3 : -3),
      y: b.y + (isAbove ? 10 : -10),
    }),
    { dash: 'solid' },
  )
  pen.dot(a, 4.5)
  pen.words(b, content, {
    look: 'speech',
    align: isRight ? 'left' : 'right',
    corner: `${isAbove ? 'bottom' : 'top'} ${isRight ? 'left' : 'right'}`,
  })
  pen.handle('start', a)
  pen.reach(a)
}
