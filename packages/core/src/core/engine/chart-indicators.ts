import {
  computeCustomIndicator,
  isCustomIndicatorType,
} from '../indicators/custom-compute'
import { IndicatorRunner } from '../indicators/indicator-runner'
import { createIndicatorWorkerClient } from '../indicators/worker/worker-client'
import type {
  IndicatorComputation,
  IndicatorDefinition,
  IndicatorInstance,
  IndicatorType,
  IndicatorValuePoint,
} from '../../types'
import type { ChartStore } from './chart-store'

let requests = 0

/** Gets the values of a chart's indicators and hands them to its store. */
export class ChartIndicators {
  private readonly worker: ReturnType<typeof createIndicatorWorkerClient>

  private readonly runner = new IndicatorRunner({
    indicators: () => this.store.getStateRef().indicators,
    compute: (indicator) => this.compute(indicator),
    current: (id) => this.store.getStateRef().indicatorResults.get(id),
    onComputed: (computations) => this.show(computations),
    onDropped: (ids) => this.store.dropIndicatorComputations(ids),
  })

  constructor(private readonly store: ChartStore) {
    this.worker = createIndicatorWorkerClient(store.performance.indicatorWorker)
  }

  /** For something a person changed: now. */
  run(): void {
    this.runner.run()
  }

  /** For new data: shortly, together with what else comes in until then. */
  schedule(): void {
    this.runner.schedule()
  }

  /** Instances whose definition arrives late are computed with it. */
  register(definition: IndicatorDefinition): void {
    this.store.indicatorRegistry.register(definition)
    this.runner.forgetType(definition.type)
    this.runner.schedule()
  }

  unregister(type: IndicatorType): boolean {
    const removed = this.store.indicatorRegistry.remove(type)
    if (removed) {
      this.runner.forgetType(type)
      this.store.dropIndicatorComputations(
        this.store
          .getStateRef()
          .indicators.filter((indicator) => indicator.type === type)
          .map((indicator) => indicator.id),
      )
    }
    return removed
  }

  dispose(): void {
    this.runner.dispose()
    this.worker.dispose()
  }

  /**
   * Built-in indicators are computed in the worker, those of the host (whose
   * compute may be async, a round-trip to Python for example) here.
   */
  private async compute(
    indicator: IndicatorInstance,
  ): Promise<Array<IndicatorValuePoint> | null> {
    const series = this.store.seriesStore.getSeriesById(indicator.seriesId, {
      clone: false,
    })
    if (!series) return null

    requests += 1
    const request = {
      requestId: `indicator_${requests}`,
      indicator,
      bars: series.bars,
      timeframeMs: this.store.getTimeframeMs(),
    }
    const response = isCustomIndicatorType(indicator.type)
      ? await computeCustomIndicator(
          this.store.indicatorRegistry.get(indicator.type),
          // Ticks go on while the host computes; what it was given stays.
          { ...request, bars: series.bars.slice() },
        )
      : await this.worker.compute(request)

    if (response.error) throw new Error(response.error)
    return response.values
  }

  private show(computations: Array<IndicatorComputation>): void {
    this.store.addIndicatorComputations(computations)
    for (const { indicator, values } of computations) {
      this.store.emitEvent({
        type: 'indicatorComputeComplete',
        payload: { indicatorId: indicator.id, valuesCount: values.length },
      })
    }
  }
}
