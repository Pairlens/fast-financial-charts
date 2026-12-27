import type { IndicatorLook, IndicatorType } from '../../types'

/** Indicators by their type. The one that comes last wins. */
export class IndicatorRegistry<Known extends IndicatorLook> {
  private readonly definitions = new Map<IndicatorType, Known>()

  constructor(known: Iterable<Known> = []) {
    for (const definition of known) this.register(definition)
  }

  register(definition: Known): void {
    this.definitions.set(definition.type, definition)
  }

  remove(type: IndicatorType): boolean {
    return this.definitions.delete(type)
  }

  get(type: IndicatorType): Known | undefined {
    return this.definitions.get(type)
  }

  all(): Array<Known> {
    return Array.from(this.definitions.values())
  }
}
