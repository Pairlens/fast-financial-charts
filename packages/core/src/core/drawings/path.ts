/** A place on the plot, in CSS pixels from its top left corner. */
export type Place = { x: number; y: number }

export type Box = { x: number; y: number; width: number; height: number }

type Step =
  | { go: 'to'; x: number; y: number }
  | { go: 'line'; x: number; y: number }
  /** One control point. */
  | { go: 'bend'; cx: number; cy: number; x: number; y: number }
  /** Two of them. */
  | {
      go: 'curve'
      ax: number
      ay: number
      bx: number
      by: number
      x: number
      y: number
    }
  /** Round a middle, from an angle on, `turn` clockwise if it is above 0. */
  | {
      go: 'arc'
      x: number
      y: number
      rx: number
      ry: number
      from: number
      turn: number
    }
  /** A picture of 100 by 100 that says something only a browser can draw. */
  | { go: 'picture'; d: string; box: Box }
  | { go: 'close' }

/** What a pen does. It can be painted, and measured without a canvas. */
export type Path = Array<Step>

export const middle = (a: Place, b: Place, share = 0.5): Place => ({
  x: a.x + (b.x - a.x) * share,
  y: a.y + (b.y - a.y) * share,
})

export const apart = (a: Place, b: Place): number =>
  Math.hypot(b.x - a.x, b.y - a.y)

/** On from `from` through `through`, by `length` pixels after it. */
export const beyond = (from: Place, through: Place, length: number): Place => {
  const distance = apart(from, through) || 1
  return {
    x: through.x + ((through.x - from.x) / distance) * length,
    y: through.y + ((through.y - from.y) / distance) * length,
  }
}

export const boxOf = (a: Place, b: Place): Box => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(b.x - a.x),
  height: Math.abs(b.y - a.y),
})

/** From place to place in straight lines. */
export const lineThrough = (...places: Array<Place>): Path =>
  places.map(({ x, y }, index) => ({ go: index === 0 ? 'to' : 'line', x, y }))

/** The same, and back to where it began. */
export const outline = (...places: Array<Place>): Path => [
  ...lineThrough(...places),
  { go: 'close' },
]

export const boxPath = ({ x, y, width, height }: Box): Path =>
  outline(
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  )

export const arcPath = (
  center: Place,
  rx: number,
  ry: number,
  from: number,
  turn: number,
): Path => [{ go: 'arc', x: center.x, y: center.y, rx, ry, from, turn }]

export const ovalPath = (center: Place, rx: number, ry: number): Path => [
  ...arcPath(center, rx, ry, 0, Math.PI * 2),
  { go: 'close' },
]

/** A line drawn by hand, without the corners between its points. */
export const smoothPath = (places: Array<Place>): Path => {
  if (places.length < 3) return lineThrough(...places)
  const path: Path = [{ go: 'to', x: places[0].x, y: places[0].y }]
  for (let i = 1; i < places.length - 1; i += 1) {
    const { x, y } = middle(places[i], places[i + 1])
    path.push({ go: 'bend', cx: places[i].x, cy: places[i].y, x, y })
  }
  const last = places[places.length - 1]
  path.push({ go: 'line', x: last.x, y: last.y })
  return path
}

const NUMBERS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6 }

/** Null if it says more than the letters above: arcs, or lower case ones. */
export const parsePath = (d: string, box: Box): Path | null => {
  const words = d.match(/[a-z]|-?\d*\.?\d+/gi)
  if (!words || words[0] !== 'M') return null
  const toX = (value: number): number => box.x + (value / 100) * box.width
  const toY = (value: number): number => box.y + (value / 100) * box.height

  const path: Path = []
  let letter = ''
  let at: Place = { x: 0, y: 0 }
  for (let i = 0; i < words.length; ) {
    if (/[a-z]/i.test(words[i])) {
      letter = words[i]
      i += 1
      if (letter === 'Z') {
        path.push({ go: 'close' })
        continue
      }
    }
    const count = NUMBERS[letter]
    if (!count || i + count > words.length) return null
    const v = words.slice(i, i + count).map(Number)
    if (v.some(Number.isNaN)) return null
    i += count
    at = {
      x: letter === 'V' ? at.x : v[letter === 'H' ? 0 : count - 2],
      y: letter === 'H' ? at.y : v[count - 1],
    }
    const x = toX(at.x)
    const y = toY(at.y)
    if (letter === 'M') {
      path.push({ go: 'to', x, y })
      // More pairs after a move are lines.
      letter = 'L'
    } else if (letter === 'Q') {
      path.push({ go: 'bend', cx: toX(v[0]), cy: toY(v[1]), x, y })
    } else if (letter === 'C') {
      path.push({
        go: 'curve',
        ax: toX(v[0]),
        ay: toY(v[1]),
        bx: toX(v[2]),
        by: toY(v[3]),
        x,
        y,
      })
    } else {
      path.push({ go: 'line', x, y })
    }
  }
  return path
}

/** An SVG path from a 100 by 100 picture, stretched over a box. */
export const picturePath = (d: string, box: Box): Path =>
  parsePath(d, box) ?? [{ go: 'picture', d, box }]

/** Puts a path on a canvas. The caller begins it, and fills or strokes it. */
export const tracePath = (ctx: CanvasRenderingContext2D, path: Path): void => {
  for (const step of path) {
    switch (step.go) {
      case 'to':
        ctx.moveTo(step.x, step.y)
        break
      case 'line':
        ctx.lineTo(step.x, step.y)
        break
      case 'bend':
        ctx.quadraticCurveTo(step.cx, step.cy, step.x, step.y)
        break
      case 'curve':
        ctx.bezierCurveTo(
          step.ax,
          step.ay,
          step.bx,
          step.by,
          step.x,
          step.y,
        )
        break
      case 'arc':
        ctx.ellipse(
          step.x,
          step.y,
          step.rx,
          step.ry,
          0,
          step.from,
          step.from + step.turn,
          step.turn < 0,
        )
        break
      case 'picture':
        // Whoever paints takes it to a Path2D.
        break
      case 'close':
        ctx.closePath()
        break
    }
  }
}

/** As many straight pieces as a bend of this length needs to look round. */
const piecesFor = (length: number): number =>
  Math.max(6, Math.min(72, Math.ceil(length / 8)))

/** The path as straight lines, one row of places for each time the pen lands. */
export const flattenPath = (path: Path): Array<Array<Place>> => {
  const rows: Array<Array<Place>> = []
  let row: Array<Place> = []
  const at = (): Place => row[row.length - 1] ?? { x: 0, y: 0 }
  const begin = (place: Place): void => {
    row = [place]
    rows.push(row)
  }

  for (const step of path) {
    switch (step.go) {
      case 'to':
        begin({ x: step.x, y: step.y })
        break
      case 'line':
        row.push({ x: step.x, y: step.y })
        break
      case 'bend':
      case 'curve': {
        const from = at()
        const bend = step.go === 'bend'
        const a = bend
          ? { x: step.cx, y: step.cy }
          : { x: step.ax, y: step.ay }
        const b = bend ? a : { x: step.bx, y: step.by }
        const pieces = piecesFor(apart(from, a) + apart(a, b) + apart(b, step))
        for (let i = 1; i <= pieces; i += 1) {
          const t = i / pieces
          const u = 1 - t
          row.push(
            bend
              ? {
                  x: u * u * from.x + 2 * u * t * a.x + t * t * step.x,
                  y: u * u * from.y + 2 * u * t * a.y + t * t * step.y,
                }
              : {
                  x:
                    u ** 3 * from.x +
                    3 * u * u * t * a.x +
                    3 * u * t * t * b.x +
                    t ** 3 * step.x,
                  y:
                    u ** 3 * from.y +
                    3 * u * u * t * a.y +
                    3 * u * t * t * b.y +
                    t ** 3 * step.y,
                },
          )
        }
        break
      }
      case 'arc': {
        const pieces = piecesFor(
          Math.abs(step.turn) * Math.max(step.rx, step.ry),
        )
        for (let i = 0; i <= pieces; i += 1) {
          const angle = step.from + (step.turn * i) / pieces
          const place = {
            x: step.x + Math.cos(angle) * step.rx,
            y: step.y + Math.sin(angle) * step.ry,
          }
          // A canvas draws a line to where an arc begins, and so do we.
          if (i === 0 && row.length === 0) begin(place)
          else row.push(place)
        }
        break
      }
      case 'picture':
        rows.push(...flattenPath(boxPath(step.box)))
        break
      case 'close':
        if (row.length > 0) row.push(row[0])
        break
    }
  }
  return rows
}

/** How far a place is from the line between two others. */
const toLine = (place: Place, a: Place, b: Place): number => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const share =
    length === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((place.x - a.x) * dx + (place.y - a.y) * dy) / length),
        )
  return Math.hypot(place.x - (a.x + share * dx), place.y - (a.y + share * dy))
}

/** How far a place is from the nearest line of a path. */
export const distanceToPath = (place: Place, path: Path): number => {
  let nearest = Infinity
  for (const row of flattenPath(path)) {
    for (let i = 1; i < row.length; i += 1) {
      nearest = Math.min(nearest, toLine(place, row[i - 1], row[i]))
    }
  }
  return nearest
}

/** 0 inside a box, and how far it is to its edge outside. */
export const distanceToBox = (place: Place, box: Box): number =>
  Math.hypot(
    Math.max(box.x - place.x, 0, place.x - box.x - box.width),
    Math.max(box.y - place.y, 0, place.y - box.y - box.height),
  )

/** The part of a line that crosses a box, or null. */
export const clipLine = (
  a: Place,
  b: Place,
  box: Box,
): { from: Place; to: Place } | null => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  let start = 0
  let end = 1
  const sides: Array<[number, number]> = [
    [-dx, a.x - box.x],
    [dx, box.x + box.width - a.x],
    [-dy, a.y - box.y],
    [dy, box.y + box.height - a.y],
  ]
  for (const [step, room] of sides) {
    if (step === 0) {
      if (room < 0) return null
      continue
    }
    const share = room / step
    if (step < 0) start = Math.max(start, share)
    else end = Math.min(end, share)
    if (start > end) return null
  }
  return { from: middle(a, b, start), to: middle(a, b, end) }
}
