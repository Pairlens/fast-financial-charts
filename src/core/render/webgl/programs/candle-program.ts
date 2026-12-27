/**
 * Rectangles for candles, histograms, ranges and columns.
 *
 * What is drawn of a bar is up to `part`:
 *   0 = body         open to close
 *   1 = wick         high to low, thin
 *   2 = hollow body  open to close, a rising one only as an outline
 *   3 = range        high to low at full width; open and close give the colour
 *
 * Prices are values of a `ValueScale`.
 */

import { VIEWPORT_UNIFORMS_GLSL } from '../shaders/viewport-glsl'
import { GeometryProgram } from './geometry-program'
import type { ViewportUniforms } from '../shaders/viewport-uniforms'
import type { Rgba } from '../../color'

export type UpDownColors = { up: Rgba; down: Rgba }

const CANDLE_VERT = `#version 300 es
precision highp float;

${VIEWPORT_UNIFORMS_GLSL}
uniform float u_halfW;

in vec2 a_quad;
in float i_open;
in float i_high;
in float i_low;
in float i_close;
in float i_barIndex;
in float i_part;

out float v_isUp;
out float v_hollow;
out vec2 v_quadPos;
out vec2 v_sizePx;
out float v_borderPx;

void main() {
  float ndcOpen = valueToNdcY(i_open);
  float ndcHigh = valueToNdcY(i_high);
  float ndcLow = valueToNdcY(i_low);
  float ndcClose = valueToNdcY(i_close);
  float ndcX = indexToNdcX(i_barIndex);

  v_isUp = i_close >= i_open ? 1.0 : 0.0;

  float bodyTop = max(ndcOpen, ndcClose);
  float bodyBot = min(ndcOpen, ndcClose);

  // Never thinner than a physical pixel
  float pixelW = 2.0 / u_viewportW;
  float pixelH = 2.0 / u_viewportH;
  float wickHalfW = max(pixelW * 0.5, u_halfW * 0.14);

  bool isWick = i_part > 0.5 && i_part < 1.5;
  bool isRange = i_part > 2.5;

  float left;
  float right;
  float top;
  float bottom;

  if (isWick) {
    left = ndcX - wickHalfW;
    right = ndcX + wickHalfW;
    top = ndcHigh;
    bottom = ndcLow;
  } else {
    left = ndcX - u_halfW;
    right = ndcX + u_halfW;
    // Range bodies (partType 3) span high..low; regular bodies span open..close
    top = isRange ? max(ndcHigh, ndcLow) : bodyTop;
    bottom = isRange ? min(ndcHigh, ndcLow) : bodyBot;

    // Enforce minimum 1 physical pixel height for doji candles
    if (top - bottom < pixelH) {
      float center = (top + bottom) * 0.5;
      top = center + pixelH * 0.5;
      bottom = center - pixelH * 0.5;
    }
  }

  // Snap all edges to physical pixel centers for razor-sharp rendering
  left = snapX(left);
  right = snapX(right);
  top = snapY(top);
  bottom = snapY(bottom);

  // Hollow candles: up bodies (partType 2) render as border-only in the
  // fragment shader. Border thickness matches the wick width.
  v_hollow = (i_part > 1.5 && i_part < 2.5 && v_isUp > 0.5) ? 1.0 : 0.0;
  v_quadPos = a_quad;
  v_sizePx = vec2(
    (right - left) * u_viewportW * 0.5,
    (top - bottom) * u_viewportH * 0.5
  );
  v_borderPx = max(1.0, wickHalfW * u_viewportW);

  float px = mix(left, right, a_quad.x);
  float py = mix(bottom, top, a_quad.y);
  gl_Position = vec4(px, py, 0.0, 1.0);
}
`

const CANDLE_FRAG = `#version 300 es
precision highp float;

uniform vec4 u_upColor;
uniform vec4 u_downColor;

in float v_isUp;
in float v_hollow;
in vec2 v_quadPos;
in vec2 v_sizePx;
in float v_borderPx;
out vec4 fragColor;

void main() {
  vec4 candleColor = v_isUp > 0.5 ? u_upColor : u_downColor;
  if (v_hollow > 0.5) {
    // Discard interior fragments, keeping a border of v_borderPx pixels
    vec2 px = v_quadPos * v_sizePx;
    vec2 edgeDist = min(px, v_sizePx - px);
    if (min(edgeDist.x, edgeDist.y) > v_borderPx) {
      discard;
    }
  }
  fragColor = candleColor;
}
`

export class CandleProgram extends GeometryProgram {
  constructor(gl: WebGL2RenderingContext) {
    super(gl, {
      name: 'candles',
      vertex: CANDLE_VERT,
      fragment: CANDLE_FRAG,
      attributes: ['i_open', 'i_high', 'i_low', 'i_close', 'i_barIndex', 'i_part'],
      shape: 'instances',
    })
  }

  draw(
    first: number,
    count: number,
    colors: UpDownColors,
    viewport: ViewportUniforms,
  ): void {
    if (count <= 0) return
    this.use(viewport)
    this.gl.uniform4fv(this.uniform('u_upColor'), colors.up)
    this.gl.uniform4fv(this.uniform('u_downColor'), colors.down)
    this.drawItems(first, count)
  }
}
