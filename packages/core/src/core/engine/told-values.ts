import { sameContent } from '../options/same-content'

/** Longer than any host needs to answer, and a page never fills up with it. */
const KEPT = 120

/**
 * What the chart has told its host and not heard back yet.
 *
 * A host that keeps the drawings itself puts what it is told into its state and
 * hands that back, a moment later. While somebody drags, the chart is ahead by
 * then, and taking the older answer for a wish would pull the drawing back out
 * of the hand.
 */
export class ToldValues {
  private values: Array<unknown> = []

  add(value: unknown): void {
    this.values.push(value)
    if (this.values.length > KEPT) this.values.shift()
  }

  /** Whether this is an answer. What was told before it is answered with it. */
  isAnswer(value: unknown): boolean {
    const at = this.values.findLastIndex((told) => sameContent(told, value))
    this.values = at === -1 ? [] : this.values.slice(at + 1)
    return at !== -1
  }
}
