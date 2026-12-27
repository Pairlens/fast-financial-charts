import { BUILT_IN_LOOKS } from './built-in'
import { INDICATOR_COMPUTE_DISPATCH } from './compute/dispatch'
import { IndicatorRegistry } from './indicator-registry'
import type { IndicatorDefinition } from '../../types'

/** Every built-in indicator with its formula, for computing without a chart. */
export class DefaultIndicatorRegistry extends IndicatorRegistry<IndicatorDefinition> {
  registerDefaults(): void {
    for (const look of BUILT_IN_LOOKS) {
      this.register({
        ...look,
        compute: INDICATOR_COMPUTE_DISPATCH[look.type],
      })
    }
  }
}

export const createDefaultIndicatorRegistry = (): DefaultIndicatorRegistry => {
  const registry = new DefaultIndicatorRegistry()
  registry.registerDefaults()
  return registry
}
