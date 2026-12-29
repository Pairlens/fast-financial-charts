/**
 * How far the drawings and indicators are that a host draws in front of
 * somebody, bit by bit. What is not here is there as a whole.
 */
export class DrawnParts {
  private readonly shares = new Map<string, number>()

  private isPicture = false

  get isBusy(): boolean {
    return this.shares.size > 0
  }

  /** 0 is nothing yet, 1 is all of it. */
  of(id: string): number {
    return this.isPicture ? 1 : (this.shares.get(id) ?? 1)
  }

  set(id: string, share: number): void {
    // NaN is all of it too: nothing may stay away because of a bad sum.
    if (share < 1) this.shares.set(id, Math.max(0, share))
    else this.shares.delete(id)
  }

  /** A picture that somebody takes has everything on it. */
  whole<T>(take: () => T): T {
    this.isPicture = true
    try {
      return take()
    } finally {
      this.isPicture = false
    }
  }
}
