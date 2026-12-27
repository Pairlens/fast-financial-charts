/** Where the chart is on the page. */
export class PagePlace {
  private rect: DOMRect | null = null

  constructor(private readonly canvas: HTMLElement) {}

  /**
   * It is somewhere else now, or may be. Measured once per visit of the
   * pointer, not per move, which would lay out the page every time.
   */
  readonly forget = (): void => {
    this.rect = null
  }

  /** A place on the page as one on the chart. */
  onChart(place: { clientX: number; clientY: number }): {
    x: number
    y: number
  } {
    this.rect ??= this.canvas.getBoundingClientRect()
    return {
      x: place.clientX - this.rect.left,
      y: place.clientY - this.rect.top,
    }
  }
}
