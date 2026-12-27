export const MS_PER_DAY = 86_400_000

/** The session a bar belongs to on a chart of less than a day per bar. */
export const utcDay = (ts: number): number => Math.floor(ts / MS_PER_DAY)
