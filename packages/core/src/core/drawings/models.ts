export const DEFAULT_DRAWING_LINE_WIDTH = 2

/** Text somebody writes on the chart, in pixels. */
export const DEFAULT_DRAWING_TEXT_SIZE = 14

/**
 * A colour for each family of tools, so that a level is told from a pattern at
 * a glance. Green and red are not here: they mean money.
 */
export const DRAWING_COLORS = {
  line: '#ddb049',
  channel: '#ef852e',
  level: '#53cae1',
  pattern: '#d58be6',
  note: '#dcd7cf',
} as const
