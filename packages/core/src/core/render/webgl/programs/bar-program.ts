/**
 * Western bars: a line from low to high with a tick to the left for the open
 * and one to the right for the close.
 *
 * What is drawn of a bar is up to `part`: 0 the line, 1 the open, 2 the close.
 * Prices are values of a `ValueScale`.
 */

import { VIEWPORT_UNIFORMS_GLSL } from '../shaders/viewport-glsl'
import { GeometryProgram } from './geometry-program'
import type { ViewportUniforms } from '../shaders/viewport-uniforms'
import type { UpDownColors } from './candle-program'

const BAR_VERT = `#version 300 es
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

void main() {
  float ndcOpen = valueToNdcY(i_open);
  float ndcHigh = valueToNdcY(i_high);
  float ndcLow = valueToNdcY(i_low);
  float ndcClose = valueToNdcY(i_close);
  float ndcX = indexToNdcX(i_barIndex);

  v_isUp = i_close >= i_open ? 1.0 : 0.0;

  // Never thinner than a physical pixel
  float pixelW = 2.0 / u_viewportW;
  float wickHalfW = max(pixelW * 0.5, u_halfW * 0.14);

  float left;
  float right;
  float top;
  float bottom;

  if (i_part < 0.5) {
    // Vertical range line (low -> high)
    left = ndcX - wickHalfW;
    right = ndcX + wickHalfW;
    top = ndcHigh;
    bottom = ndcLow;
  } else if (i_part < 1.5) {
    // Left open tick (horizontal line from left edge to center)
    left = ndcX - u_halfW;
    right = ndcX;
    top = ndcOpen + wickHalfW;
    bottom = ndcOpen - wickHalfW;
  } else {
    // Right close tick (horizontal line from center to right edge)
    left = ndcX;
    right = ndcX + u_halfW;
    top = ndcClose + wickHalfW;
    bottom = ndcClose - wickHalfW;
  }

  // Snap all edges to physical pixel centers
  left = snapX(left);
  right = snapX(right);
  top = snapY(top);
  bottom = snapY(bottom);

  float px = mix(left, right, a_quad.x);
  float py = mix(bottom, top, a_quad.y);
  gl_Position = vec4(px, py, 0.0, 1.0);
}
`

const BAR_FRAG = `#version 300 es
precision highp float;

uniform vec4 u_upColor;
uniform vec4 u_downColor;

in float v_isUp;
out vec4 fragColor;

void main() {
  fragColor = v_isUp > 0.5 ? u_upColor : u_downColor;
}
`

export class BarProgram extends GeometryProgram {
  constructor(gl: WebGL2RenderingContext) {
    super(gl, {
      name: 'bars',
      vertex: BAR_VERT,
      fragment: BAR_FRAG,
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
