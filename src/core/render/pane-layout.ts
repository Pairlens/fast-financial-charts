import type { IndicatorInstance } from '../../types'
import type { PaneManager } from '../engine/pane-manager'

export type PaneLayout = {
  mainHeight: number
  indicatorHeight: number
  hasIndicatorPane: boolean
}

/**
 * Multi-pane layout computation.
 * Delegates to PaneManager when user panes exist, or falls back to legacy
 * 2-pane layout when only 'overlay' / 'separate' indicators are used.
 */
export const computeMultiPaneLayout = (
  totalHeight: number,
  indicators: Array<IndicatorInstance>,
  paneManager: PaneManager,
): PaneLayout => {
  // If the PaneManager has explicit panes, use it
  if (paneManager.getPaneCount() > 0) {
    const multiLayout = paneManager.computeLayout(totalHeight)
    return {
      mainHeight: multiLayout.mainHeight,
      indicatorHeight: multiLayout.userPanesHeight,
      hasIndicatorPane: multiLayout.hasUserPanes,
    }
  }

  // Otherwise check if any indicators need a 'separate' pane (legacy behavior)
  const separateCount = indicators.filter(
    (indicator) => indicator.visible && indicator.pane === 'separate',
  ).length

  if (separateCount === 0) {
    return {
      mainHeight: Math.max(1, totalHeight),
      indicatorHeight: 0,
      hasIndicatorPane: false,
    }
  }

  // Auto-create a default pane when legacy 'separate' indicators exist
  // but no explicit panes were configured
  const ratio = paneManager.getUserPanesRatio(separateCount)
  const indicatorHeight = Math.max(120, Math.floor(totalHeight * ratio))

  return {
    mainHeight: Math.max(1, totalHeight - indicatorHeight),
    indicatorHeight,
    hasIndicatorPane: true,
  }
}
