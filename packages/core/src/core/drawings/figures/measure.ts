import { arrowTip } from '../figure'
import { boxOf, boxPath, lineThrough } from '../path'
import { barsApart } from '../writer'
import { moveOf, timeOf } from './lines'
import type { Pen, Spot } from '../figure'

/** How far a price went, in how much time. Green for up, red for down. */
export const drawMeasure = (pen: Pen, a: Spot, b: Spot): void => {
  const box = boxOf(a, b)
  const isUp = b.price >= a.price
  const color = isUp ? 'up' : 'down'
  const right = box.x + box.width
  const x = box.x + box.width / 2
  const line = { color, width: 2, dash: 'solid' } as const

  pen.fill(boxPath(box), 0.13, color)
  pen.segment({ x: box.x, y: a.y }, { x: right, y: a.y }, line)
  pen.segment({ x: box.x, y: b.y }, { x: right, y: b.y }, line)
  if (box.height > 26) {
    const isRising = b.y < a.y
    const tip = { x, y: b.y + (isRising ? 3 : -3) }
    pen.segment({ x, y: a.y }, tip, { ...line, isGrip: false })
    pen.line(arrowTip(tip, isRising ? -Math.PI / 2 : Math.PI / 2, 8), {
      ...line,
      isGrip: false,
    })
  }
  pen.tag(
    { x, y: b.y + (b.y <= a.y ? -8 : 8) },
    [moveOf(pen, a, b), [{ text: timeOf(pen, a, b), tone: 'word' }]],
    { look: 'card', align: 'center', rise: b.y <= a.y ? 'above' : 'below' },
  )
  pen.figure.area = box
  pen.ends(a, b)
  pen.reach(a, b)
}

export const drawDateRange = (pen: Pen, a: Spot, b: Spot): void => {
  const { bars, height, writer } = pen.view
  const box = boxOf(a, b)
  const way = b.x >= a.x ? 1 : -1
  const { y } = a

  pen.fill(boxPath({ ...box, y: 0, height }), 0.09)
  pen.segment({ x: a.x, y: 0 }, { x: a.x, y: height })
  pen.segment({ x: b.x, y: 0 }, { x: b.x, y: height })
  if (box.width > 14) {
    const tip = { x: b.x - 5 * way, y }
    const line = { width: 1.5, isGrip: false } as const
    pen.line(lineThrough({ x: a.x + 5 * way, y }, tip), line)
    pen.line(arrowTip(tip, way > 0 ? 0 : Math.PI, 8), {
      ...line,
      dash: 'solid',
    })
  }
  pen.tag(
    { x: (a.x + b.x) / 2, y: y - 9 },
    [
      [{ text: writer.span(a.ts, b.ts), tone: 'strong' }],
      [
        {
          text: writer.words.bars(barsApart(bars, a.ts, b.ts)),
          tone: 'word',
        },
      ],
    ],
    { look: 'card', align: 'center', rise: 'above' },
  )
  pen.figure.times.push(a.ts, b.ts)
  pen.handle('start', a)
  pen.handle('end', { x: b.x, y }, 'time')
}
