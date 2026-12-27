import { Directive, TemplateRef, inject } from '@angular/core'
import type {
  ChartContextMenuPayload,
  ChartHudPayload,
  ChartSnapshotLite,
} from '@pairlens/fast-financial-charts'

// Marks for the templates a chart takes. They tell Angular the types of what
// `let` gets in them.

/**
 * What is under the pointer, in the top right corner of the plot.
 *
 * ```html
 * <p *chartHud="let hud">{{ hud.hoveredBar?.close }}</p>
 * ```
 */
@Directive({ selector: 'ng-template[chartHud]' })
export class ChartHud {
  readonly template = inject<TemplateRef<ChartHudContext>>(TemplateRef)

  static ngTemplateContextGuard(
    _: ChartHud,
    _context: unknown,
  ): _context is ChartHudContext {
    return true
  }
}

export type ChartHudContext = { $implicit: ChartHudPayload }

/**
 * In the top left corner. Gets what the chart shows.
 *
 * ```html
 * <span *chartTopBar="let state">{{ state.indicators.length }} indicators</span>
 * ```
 */
@Directive({ selector: 'ng-template[chartTopBar]' })
export class ChartTopBar {
  readonly template = inject<TemplateRef<ChartTopBarContext>>(TemplateRef)

  static ngTemplateContextGuard(
    _: ChartTopBar,
    _context: unknown,
  ): _context is ChartTopBarContext {
    return true
  }
}

export type ChartTopBarContext = { $implicit: ChartSnapshotLite }

/**
 * Where somebody right-clicked. Closes with a press elsewhere and Escape.
 *
 * ```html
 * <app-menu *chartContextMenu="let at; close as close" [bar]="at.nearestBar" (done)="close()" />
 * ```
 */
@Directive({ selector: 'ng-template[chartContextMenu]' })
export class ChartContextMenu {
  readonly template = inject<TemplateRef<ChartContextMenuContext>>(TemplateRef)

  static ngTemplateContextGuard(
    _: ChartContextMenu,
    _context: unknown,
  ): _context is ChartContextMenuContext {
    return true
  }
}

export type ChartContextMenuContext = {
  $implicit: ChartContextMenuPayload
  close: () => void
}
