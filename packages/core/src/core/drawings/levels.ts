/** Every level a tool starts with. A drawing can bring its own. */

export const DEFAULT_FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]

export const DEFAULT_FIB_EXTENSION_LEVELS = [
  0, 0.236, 0.382, 0.5, 0.618, 1, 1.618, 2.618,
]

export const DEFAULT_FIB_CHANNEL_LEVELS = DEFAULT_FIB_LEVELS

/** Bars from the first point, counted in steps as long as the two points. */
export const DEFAULT_FIB_TIME_ZONE_LEVELS = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55]

/** Shares of the radius at which a wedge has an arc. */
export const DEFAULT_FIB_WEDGE_LEVELS = [0.382, 0.5, 0.618, 0.786, 1]

/** Where the lines inside a Gann box are, both ways. */
export const DEFAULT_GANN_BOX_LEVELS = [0.25, 0.382, 0.5, 0.618, 0.75]

/** The rays of a Gann fan: how steep each is against the one it is drawn by. */
export const GANN_FAN_LINES: Array<{ ratio: number; label: string }> = [
  { ratio: 8, label: '8/1' },
  { ratio: 4, label: '4/1' },
  { ratio: 3, label: '3/1' },
  { ratio: 2, label: '2/1' },
  { ratio: 1, label: '1/1' },
  { ratio: 1 / 2, label: '1/2' },
  { ratio: 1 / 3, label: '1/3' },
  { ratio: 1 / 4, label: '1/4' },
  { ratio: 1 / 8, label: '1/8' },
]

/** Five waves with the move and three against it. */
export const ELLIOTT_WAVE_LABELS = ['1', '2', '3', '4', '5', 'A', 'B', 'C']
