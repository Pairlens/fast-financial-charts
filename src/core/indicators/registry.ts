import { INDICATOR_COMPUTE_DISPATCH } from './compute/dispatch'
import { adPresenter } from './presenters/ad-presenter'
import { adxPresenter } from './presenters/adx-presenter'
import { alligatorPresenter } from './presenters/alligator-presenter'
import { aroonPresenter } from './presenters/aroon-presenter'
import { atrPresenter } from './presenters/atr-presenter'
import { awesomeOscillatorPresenter } from './presenters/awesome-oscillator-presenter'
import { bandPresenter } from './presenters/band-presenter'
import { chandeKrollStopPresenter } from './presenters/chande-kroll-stop-presenter'
import { directionalMovementPresenter } from './presenters/directional-movement-presenter'
import { choppinessPresenter } from './presenters/choppiness-presenter'
import { emaPresenter } from './presenters/ema-presenter'
import { envelopesPresenter } from './presenters/envelopes-presenter'
import { guppyPresenter } from './presenters/guppy-presenter'
import { ichimokuPresenter } from './presenters/ichimoku-presenter'
import {
  emaCrossPresenter,
  maCrossPresenter,
  maWithEmaCrossPresenter,
} from './presenters/ma-cross-presenter'
import { macdPresenter } from './presenters/macd-presenter'
import { massIndexPresenter } from './presenters/mass-index-presenter'
import { mfiPresenter } from './presenters/mfi-presenter'
import { multiMaPresenter } from './presenters/multi-ma-presenter'
import { obvPresenter } from './presenters/obv-presenter'
import { parabolicSarPresenter } from './presenters/parabolic-sar-presenter'
import { pivotPointsPresenter } from './presenters/pivot-points-presenter'
import { rsiPresenter } from './presenters/rsi-presenter'
import {
  fisherPresenter,
  klingerPresenter,
  kstPresenter,
  rviPresenter,
  smiErgodicPresenter,
  tsiPresenter,
} from './presenters/signal-line-presenter'
import { smaPresenter } from './presenters/sma-presenter'
import { stochRsiPresenter } from './presenters/stoch-rsi-presenter'
import { stochasticPresenter } from './presenters/stochastic-presenter'
import { supertrendPresenter } from './presenters/supertrend-presenter'
import { trixPresenter } from './presenters/trix-presenter'
import { ultimateOscillatorPresenter } from './presenters/ultimate-oscillator-presenter'
import { volumePresenter } from './presenters/volume-presenter'
import { vortexPresenter } from './presenters/vortex-presenter'
import { vwapPresenter } from './presenters/vwap-presenter'
import { williamsFractalPresenter } from './presenters/williams-fractal-presenter'
import { williamsRPresenter } from './presenters/williams-r-presenter'
import { zigzagPresenter } from './presenters/zigzag-presenter'
import {
  bbPercentPresenter,
  bbWidthPresenter,
  bopPresenter,
  cciPresenter,
  chaikinOscPresenter,
  chaikinVolPresenter,
  cmfPresenter,
  cmoPresenter,
  coppockPresenter,
  dpoPresenter,
  elderForcePresenter,
  eomPresenter,
  historicalVolPresenter,
  linRegSlopePresenter,
  momentumPresenter,
  netVolumePresenter,
  priceOscPresenter,
  rankCorrelationPresenter,
  rocPresenter,
  stdDevPresenter,
  volumeOscPresenter,
} from './presenters/zero-line-presenter'
import { withPriceScale } from './presenters/with-price-scale'
import type { IndicatorDefinition, IndicatorInstance } from '../../types'

export class DefaultIndicatorRegistry {
  private readonly definitions = new Map<
    IndicatorInstance['type'],
    IndicatorDefinition
  >()

  register(definition: IndicatorDefinition): void {
    this.definitions.set(definition.type, definition)
  }

  remove(type: IndicatorInstance['type']): boolean {
    return this.definitions.delete(type)
  }

  get(type: IndicatorInstance['type']): IndicatorDefinition | undefined {
    return this.definitions.get(type)
  }

  all(): Array<IndicatorDefinition> {
    return Array.from(this.definitions.values())
  }

  registerDefaults(): void {
    const add = (definition: IndicatorDefinition): void =>
      this.register({
        ...definition,
        presenter: withPriceScale(definition.presenter),
      })

    add({
      type: 'EMA',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.EMA,
      presenter: emaPresenter,
    })

    add({
      type: 'SMA',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.SMA,
      presenter: smaPresenter,
    })

    add({
      type: 'VWAP',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.VWAP,
      presenter: vwapPresenter,
    })

    add({
      type: 'BollingerBands',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.BollingerBands,
      presenter: bandPresenter,
    })

    add({
      type: 'RSI',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.RSI,
      presenter: rsiPresenter,
    })

    add({
      type: 'MACD',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.MACD,
      presenter: macdPresenter,
    })

    add({
      type: 'ATR',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.ATR,
      presenter: atrPresenter,
    })

    add({
      type: 'Volume',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.Volume,
      presenter: volumePresenter,
    })

    // Tier 1
    add({
      type: 'Stochastic',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.Stochastic,
      presenter: stochasticPresenter,
    })

    add({
      type: 'StochRSI',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.StochRSI,
      presenter: stochRsiPresenter,
    })

    add({
      type: 'SuperTrend',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.SuperTrend,
      presenter: supertrendPresenter,
    })

    add({
      type: 'Ichimoku',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.Ichimoku,
      presenter: ichimokuPresenter,
    })

    add({
      type: 'ADX',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.ADX,
      presenter: adxPresenter,
    })

    add({
      type: 'OBV',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.OBV,
      presenter: obvPresenter,
    })

    add({
      type: 'DonchianChannels',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.DonchianChannels,
      presenter: bandPresenter,
    })

    add({
      type: 'KeltnerChannels',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.KeltnerChannels,
      presenter: bandPresenter,
    })

    // Tier 2
    add({
      type: 'WilliamsR',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.WilliamsR,
      presenter: williamsRPresenter,
    })

    add({
      type: 'ParabolicSAR',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.ParabolicSAR,
      presenter: parabolicSarPresenter,
    })

    add({
      type: 'MFI',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.MFI,
      presenter: mfiPresenter,
    })

    add({
      type: 'CMF',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.CMF,
      presenter: cmfPresenter,
    })

    add({
      type: 'AD',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.AD,
      presenter: adPresenter,
    })

    add({
      type: 'ROC',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.ROC,
      presenter: rocPresenter,
    })

    add({
      type: 'WMA',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.WMA,
      presenter: smaPresenter,
    })

    add({
      type: 'DEMA',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.DEMA,
      presenter: emaPresenter,
    })

    add({
      type: 'TEMA',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.TEMA,
      presenter: emaPresenter,
    })

    // Tier 3
    add({
      type: 'Aroon',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.Aroon,
      presenter: aroonPresenter,
    })

    add({
      type: 'Momentum',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.Momentum,
      presenter: momentumPresenter,
    })

    add({
      type: 'CCI',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.CCI,
      presenter: cciPresenter,
    })

    add({
      type: 'Alligator',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.Alligator,
      presenter: alligatorPresenter,
    })

    add({
      type: 'BBPercent',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.BBPercent,
      presenter: bbPercentPresenter,
    })

    add({
      type: 'TRIX',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.TRIX,
      presenter: trixPresenter,
    })

    // Tier 4
    add({
      type: 'HMA',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.HMA,
      presenter: smaPresenter,
    })

    add({
      type: 'VWMA',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.VWMA,
      presenter: smaPresenter,
    })

    add({
      type: 'ALMA',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.ALMA,
      presenter: smaPresenter,
    })

    add({
      type: 'KAMA',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.KAMA,
      presenter: emaPresenter,
    })

    add({
      type: 'AwesomeOscillator',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.AwesomeOscillator,
      presenter: awesomeOscillatorPresenter,
    })

    add({
      type: 'ChoppinessIndex',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.ChoppinessIndex,
      presenter: choppinessPresenter,
    })

    add({
      type: 'FisherTransform',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.FisherTransform,
      presenter: fisherPresenter,
    })

    add({
      type: 'VortexIndicator',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.VortexIndicator,
      presenter: vortexPresenter,
    })

    add({
      type: 'UltimateOscillator',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.UltimateOscillator,
      presenter: ultimateOscillatorPresenter,
    })

    add({
      type: 'CoppockCurve',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.CoppockCurve,
      presenter: coppockPresenter,
    })

    add({
      type: 'KST',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.KST,
      presenter: kstPresenter,
    })

    add({
      type: 'ElderForceIndex',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.ElderForceIndex,
      presenter: elderForcePresenter,
    })

    add({
      type: 'KlingerOscillator',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.KlingerOscillator,
      presenter: klingerPresenter,
    })

    add({
      type: 'BBWidth',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.BBWidth,
      presenter: bbWidthPresenter,
    })

    add({
      type: 'HistoricalVolatility',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.HistoricalVolatility,
      presenter: historicalVolPresenter,
    })

    add({
      type: 'PivotPoints',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.PivotPoints,
      presenter: pivotPointsPresenter,
    })

    add({
      type: 'DPO',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.DPO,
      presenter: dpoPresenter,
    })

    add({
      type: 'WilliamsFractal',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.WilliamsFractal,
      presenter: williamsFractalPresenter,
    })

    add({
      type: 'ZigZag',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.ZigZag,
      presenter: zigzagPresenter,
    })

    // Tier 5
    add({
      type: 'SMMA',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.SMMA,
      presenter: smaPresenter,
    })

    add({
      type: 'LSMA',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.LSMA,
      presenter: smaPresenter,
    })

    add({
      type: 'McGinleyDynamic',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.McGinleyDynamic,
      presenter: emaPresenter,
    })

    add({
      type: 'CMO',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.CMO,
      presenter: cmoPresenter,
    })

    add({
      type: 'RVI',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.RVI,
      presenter: rviPresenter,
    })

    add({
      type: 'TSI',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.TSI,
      presenter: tsiPresenter,
    })

    add({
      type: 'SMIErgodic',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.SMIErgodic,
      presenter: smiErgodicPresenter,
    })

    add({
      type: 'ConnorsRSI',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.ConnorsRSI,
      presenter: rsiPresenter,
    })

    add({
      type: 'BalanceOfPower',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.BalanceOfPower,
      presenter: bopPresenter,
    })

    add({
      type: 'PVT',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.PVT,
      presenter: obvPresenter,
    })

    add({
      type: 'EaseOfMovement',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.EaseOfMovement,
      presenter: eomPresenter,
    })

    add({
      type: 'VolumeOscillator',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.VolumeOscillator,
      presenter: volumeOscPresenter,
    })

    add({
      type: 'NetVolume',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.NetVolume,
      presenter: netVolumePresenter,
    })

    add({
      type: 'StandardDeviation',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.StandardDeviation,
      presenter: stdDevPresenter,
    })

    add({
      type: 'ChaikinVolatility',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.ChaikinVolatility,
      presenter: chaikinVolPresenter,
    })

    add({
      type: 'ChaikinOscillator',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.ChaikinOscillator,
      presenter: chaikinOscPresenter,
    })

    add({
      type: 'MassIndex',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.MassIndex,
      presenter: massIndexPresenter,
    })

    add({
      type: 'ChandeKrollStop',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.ChandeKrollStop,
      presenter: chandeKrollStopPresenter,
    })

    add({
      type: 'RelativeVolatilityIndex',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.RelativeVolatilityIndex,
      presenter: rsiPresenter,
    })

    add({
      type: 'AcceleratorOscillator',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.AcceleratorOscillator,
      presenter: awesomeOscillatorPresenter,
    })

    add({
      type: 'Envelopes',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.Envelopes,
      presenter: envelopesPresenter,
    })

    // Tier 6
    add({
      type: 'MACross',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.MACross,
      presenter: maCrossPresenter,
    })

    add({
      type: 'EMACross',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.EMACross,
      presenter: emaCrossPresenter,
    })

    add({
      type: 'MAWithEMACross',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.MAWithEMACross,
      presenter: maWithEmaCrossPresenter,
    })

    add({
      type: 'MovingAverageChannel',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.MovingAverageChannel,
      presenter: envelopesPresenter,
    })

    add({
      type: 'MovingAverageMultiple',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.MovingAverageMultiple,
      presenter: multiMaPresenter,
    })

    add({
      type: 'GuppyMMA',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.GuppyMMA,
      presenter: guppyPresenter,
    })

    add({
      type: 'MovingAverageHamming',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.MovingAverageHamming,
      presenter: smaPresenter,
    })

    add({
      type: 'PriceChannel',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.PriceChannel,
      presenter: bandPresenter,
    })

    add({
      type: 'LinearRegressionCurve',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.LinearRegressionCurve,
      presenter: smaPresenter,
    })

    add({
      type: 'LinearRegressionSlope',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.LinearRegressionSlope,
      presenter: linRegSlopePresenter,
    })

    add({
      type: 'AccumulativeSwingIndex',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.AccumulativeSwingIndex,
      presenter: obvPresenter,
    })

    add({
      type: 'PriceOscillator',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.PriceOscillator,
      presenter: priceOscPresenter,
    })

    add({
      type: 'DirectionalMovement',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.DirectionalMovement,
      presenter: directionalMovementPresenter,
    })

    add({
      type: 'AveragePrice',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.AveragePrice,
      presenter: smaPresenter,
    })

    add({
      type: 'MedianPrice',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.MedianPrice,
      presenter: smaPresenter,
    })

    add({
      type: 'TypicalPrice',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.TypicalPrice,
      presenter: smaPresenter,
    })

    add({
      type: 'FiftyTwoWeekHighLow',
      pane: 'overlay',
      compute: INDICATOR_COMPUTE_DISPATCH.FiftyTwoWeekHighLow,
      presenter: bandPresenter,
    })

    add({
      type: 'TrendStrengthIndex',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.TrendStrengthIndex,
      presenter: rsiPresenter,
    })

    add({
      type: 'RankCorrelationIndex',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.RankCorrelationIndex,
      presenter: rankCorrelationPresenter,
    })

    add({
      type: 'MajorityRule',
      pane: 'separate',
      compute: INDICATOR_COMPUTE_DISPATCH.MajorityRule,
      presenter: rsiPresenter,
    })
  }
}

export const createDefaultIndicatorRegistry = (): DefaultIndicatorRegistry => {
  const registry = new DefaultIndicatorRegistry()
  registry.registerDefaults()
  return registry
}
