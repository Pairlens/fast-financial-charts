/**
 * The charts on this page that listen to the keyboard. Every one of them hears
 * every key, so one has to be meant: the one the pointer was on last. Undo in
 * one chart must not undo in the chart next to it.
 */
const charts: Array<object> = []

/** A chart that has just been opened waits behind the ones in use. */
export const joinKeyboard = (chart: object): void => {
  charts.unshift(chart)
}

export const takeKeyboard = (chart: object): void => {
  if (charts.at(-1) === chart) return
  leaveKeyboard(chart)
  charts.push(chart)
}

export const leaveKeyboard = (chart: object): void => {
  const index = charts.indexOf(chart)
  if (index !== -1) charts.splice(index, 1)
}

export const hasKeyboard = (chart: object): boolean => charts.at(-1) === chart
