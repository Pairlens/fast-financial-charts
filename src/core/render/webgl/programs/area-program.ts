/**
 * The fill under a line, or between two of them. The corners come in pairs: the
 * upper edge first, then the lower one, with a colour for each.
 */

import { VIEWPORT_UNIFORMS_GLSL } from '../shaders/viewport-glsl'
import { GeometryProgram } from './geometry-program'
import type { ViewportUniforms } from '../shaders/viewport-uniforms'
import type { Rgba } from '../../color'

const AREA_VERT = `#version 300 es
precision highp float;
in float a_barIndex;
in float a_value;

${VIEWPORT_UNIFORMS_GLSL}

out float v_gradientPos;

void main() {
  float ndcX = indexToNdcX(a_barIndex);
  // The gradient runs over the plot, however far below it the baseline is.
  float ndcY = clamp(valueToNdcY(a_value), -1.0, 1.0);
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);

  // Even vertices (0, 2, 4, ...) = line points (top), odd = baseline (bottom)
  v_gradientPos = float(gl_VertexID % 2);
}
`

const AREA_FRAG = `#version 300 es
precision highp float;
uniform vec4 u_topColor;
uniform vec4 u_bottomColor;
in float v_gradientPos;
out vec4 fragColor;
void main() {
  fragColor = mix(u_topColor, u_bottomColor, v_gradientPos);
}
`

export class AreaProgram extends GeometryProgram {
  constructor(gl: WebGL2RenderingContext) {
    super(gl, {
      name: 'areas',
      vertex: AREA_VERT,
      fragment: AREA_FRAG,
      attributes: ['a_barIndex', 'a_value'],
      shape: 'strip',
    })
  }

  draw(
    first: number,
    count: number,
    colors: { top: Rgba; bottom: Rgba },
    viewport: ViewportUniforms,
  ): void {
    if (count < 4) return
    this.use(viewport)
    this.gl.uniform4fv(this.uniform('u_topColor'), colors.top)
    this.gl.uniform4fv(this.uniform('u_bottomColor'), colors.bottom)
    this.drawItems(first, count)
  }
}
