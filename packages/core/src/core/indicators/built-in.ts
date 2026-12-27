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
import type {
  IndicatorLook,
  IndicatorPane,
  IndicatorPresenter,
  IndicatorType,
} from '../../types'

const DRAWN_BY: ReadonlyArray<
  [type: IndicatorType, pane: IndicatorPane, presenter: IndicatorPresenter]
> = [
  ['EMA', 'overlay', emaPresenter],
  ['SMA', 'overlay', smaPresenter],
  ['VWAP', 'overlay', vwapPresenter],
  ['BollingerBands', 'overlay', bandPresenter],
  ['RSI', 'separate', rsiPresenter],
  ['MACD', 'separate', macdPresenter],
  ['ATR', 'separate', atrPresenter],
  ['Volume', 'separate', volumePresenter],
  ['Stochastic', 'separate', stochasticPresenter],
  ['StochRSI', 'separate', stochRsiPresenter],
  ['SuperTrend', 'overlay', supertrendPresenter],
  ['Ichimoku', 'overlay', ichimokuPresenter],
  ['ADX', 'separate', adxPresenter],
  ['OBV', 'separate', obvPresenter],
  ['DonchianChannels', 'overlay', bandPresenter],
  ['KeltnerChannels', 'overlay', bandPresenter],
  ['WilliamsR', 'separate', williamsRPresenter],
  ['ParabolicSAR', 'overlay', parabolicSarPresenter],
  ['MFI', 'separate', mfiPresenter],
  ['CMF', 'separate', cmfPresenter],
  ['AD', 'separate', adPresenter],
  ['ROC', 'separate', rocPresenter],
  ['WMA', 'overlay', smaPresenter],
  ['DEMA', 'overlay', emaPresenter],
  ['TEMA', 'overlay', emaPresenter],
  ['Aroon', 'separate', aroonPresenter],
  ['Momentum', 'separate', momentumPresenter],
  ['CCI', 'separate', cciPresenter],
  ['Alligator', 'overlay', alligatorPresenter],
  ['BBPercent', 'separate', bbPercentPresenter],
  ['TRIX', 'separate', trixPresenter],
  ['HMA', 'overlay', smaPresenter],
  ['VWMA', 'overlay', smaPresenter],
  ['ALMA', 'overlay', smaPresenter],
  ['KAMA', 'overlay', emaPresenter],
  ['AwesomeOscillator', 'separate', awesomeOscillatorPresenter],
  ['ChoppinessIndex', 'separate', choppinessPresenter],
  ['FisherTransform', 'separate', fisherPresenter],
  ['VortexIndicator', 'separate', vortexPresenter],
  ['UltimateOscillator', 'separate', ultimateOscillatorPresenter],
  ['CoppockCurve', 'separate', coppockPresenter],
  ['KST', 'separate', kstPresenter],
  ['ElderForceIndex', 'separate', elderForcePresenter],
  ['KlingerOscillator', 'separate', klingerPresenter],
  ['BBWidth', 'separate', bbWidthPresenter],
  ['HistoricalVolatility', 'separate', historicalVolPresenter],
  ['PivotPoints', 'overlay', pivotPointsPresenter],
  ['DPO', 'separate', dpoPresenter],
  ['WilliamsFractal', 'overlay', williamsFractalPresenter],
  ['ZigZag', 'overlay', zigzagPresenter],
  ['SMMA', 'overlay', smaPresenter],
  ['LSMA', 'overlay', smaPresenter],
  ['McGinleyDynamic', 'overlay', emaPresenter],
  ['CMO', 'separate', cmoPresenter],
  ['RVI', 'separate', rviPresenter],
  ['TSI', 'separate', tsiPresenter],
  ['SMIErgodic', 'separate', smiErgodicPresenter],
  ['ConnorsRSI', 'separate', rsiPresenter],
  ['BalanceOfPower', 'separate', bopPresenter],
  ['PVT', 'separate', obvPresenter],
  ['EaseOfMovement', 'separate', eomPresenter],
  ['VolumeOscillator', 'separate', volumeOscPresenter],
  ['NetVolume', 'separate', netVolumePresenter],
  ['StandardDeviation', 'separate', stdDevPresenter],
  ['ChaikinVolatility', 'separate', chaikinVolPresenter],
  ['ChaikinOscillator', 'separate', chaikinOscPresenter],
  ['MassIndex', 'separate', massIndexPresenter],
  ['ChandeKrollStop', 'overlay', chandeKrollStopPresenter],
  ['RelativeVolatilityIndex', 'separate', rsiPresenter],
  ['AcceleratorOscillator', 'separate', awesomeOscillatorPresenter],
  ['Envelopes', 'overlay', envelopesPresenter],
  ['MACross', 'overlay', maCrossPresenter],
  ['EMACross', 'overlay', emaCrossPresenter],
  ['MAWithEMACross', 'overlay', maWithEmaCrossPresenter],
  ['MovingAverageChannel', 'overlay', envelopesPresenter],
  ['MovingAverageMultiple', 'overlay', multiMaPresenter],
  ['GuppyMMA', 'overlay', guppyPresenter],
  ['MovingAverageHamming', 'overlay', smaPresenter],
  ['PriceChannel', 'overlay', bandPresenter],
  ['LinearRegressionCurve', 'overlay', smaPresenter],
  ['LinearRegressionSlope', 'separate', linRegSlopePresenter],
  ['AccumulativeSwingIndex', 'separate', obvPresenter],
  ['PriceOscillator', 'separate', priceOscPresenter],
  ['DirectionalMovement', 'separate', directionalMovementPresenter],
  ['AveragePrice', 'overlay', smaPresenter],
  ['MedianPrice', 'overlay', smaPresenter],
  ['TypicalPrice', 'overlay', smaPresenter],
  ['FiftyTwoWeekHighLow', 'overlay', bandPresenter],
  ['TrendStrengthIndex', 'separate', rsiPresenter],
  ['RankCorrelationIndex', 'separate', rankCorrelationPresenter],
  ['MajorityRule', 'separate', rsiPresenter],
]

/**
 * Where the built-in indicators go and how they are drawn. Not how they are
 * computed: that happens in the worker, and a page that only shows values need
 * not load the formulas of all of them.
 */
export const BUILT_IN_LOOKS: ReadonlyArray<IndicatorLook> = DRAWN_BY.map(
  ([type, pane, presenter]) => ({
    type,
    pane,
    presenter: withPriceScale(presenter),
  }),
)
