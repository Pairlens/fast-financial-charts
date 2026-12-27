/**
 * A line of any width, as a ribbon with mitred corners.
 *
 * Every point of the line is two corners of the ribbon, `side` -1 and 1. Both
 * know the points before and after, so the shader can turn them outwards by
 * half the width in pixels, the same at every zoom.
 */

import { VIEWPORT_UNIFORMS_GLSL } from '../shaders/viewport-glsl'
import { GeometryProgram } from './geometry-program'
import type { ViewportUniforms } from '../shaders/viewport-uniforms'
import type { Rgba } from '../../color'

const THICK_LINE_VERT = `#version 300 es
precision highp float;

${VIEWPORT_UNIFORMS_GLSL}

in float a_barIndex;
in float a_value;
in float a_prevBarIndex;
in float a_prevValue;
in float a_nextBarIndex;
in float a_nextValue;
in float a_side;

uniform float u_halfLineWidth;

void main() {
  // Convert current, prev, next to NDC
  vec2 curr = vec2(indexToNdcX(a_barIndex), valueToNdcY(a_value));
  vec2 prev = vec2(indexToNdcX(a_prevBarIndex), valueToNdcY(a_prevValue));
  vec2 next = vec2(indexToNdcX(a_nextBarIndex), valueToNdcY(a_nextValue));

  // Convert NDC to screen space (pixels)
  vec2 currPx = (curr * 0.5 + 0.5) * vec2(u_viewportW, u_viewportH);
  vec2 prevPx = (prev * 0.5 + 0.5) * vec2(u_viewportW, u_viewportH);
  vec2 nextPx = (next * 0.5 + 0.5) * vec2(u_viewportW, u_viewportH);

  // Segment directions in screen space
  vec2 dir1 = currPx - prevPx;
  vec2 dir2 = nextPx - currPx;

  float len1 = length(dir1);
  float len2 = length(dir2);

  // Handle edge cases: first/last point or zero-length segments
  vec2 normal;
  if (len1 < 0.001 && len2 < 0.001) {
    normal = vec2(0.0, 1.0);
  } else if (len1 < 0.001) {
    vec2 d = normalize(dir2);
    normal = vec2(-d.y, d.x);
  } else if (len2 < 0.001) {
    vec2 d = normalize(dir1);
    normal = vec2(-d.y, d.x);
  } else {
    vec2 d1 = normalize(dir1);
    vec2 d2 = normalize(dir2);
    vec2 tangent = normalize(d1 + d2);
    vec2 miter = vec2(-tangent.y, tangent.x);

    // Miter length correction — clamp to prevent spikes at sharp angles
    vec2 n1 = vec2(-d1.y, d1.x);
    float miterDot = dot(miter, n1);
    float miterScale = 1.0 / max(abs(miterDot), 0.4);
    // Cap miter at 2.5x to prevent extreme spikes
    miterScale = min(miterScale, 2.5);

    normal = miter * miterScale;
  }

  // Extrude by halfLineWidth in screen space
  vec2 offsetPx = currPx + a_side * normal * u_halfLineWidth;

  // Convert back to NDC
  vec2 ndc = (offsetPx / vec2(u_viewportW, u_viewportH)) * 2.0 - 1.0;
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`

const THICK_LINE_FRAG = `#version 300 es
precision highp float;
uniform vec4 u_color;
out vec4 fragColor;
void main() {
  fragColor = u_color;
}
`

export class ThickLineProgram extends GeometryProgram {
  constructor(gl: WebGL2RenderingContext) {
    super(gl, {
      name: 'lines',
      vertex: THICK_LINE_VERT,
      fragment: THICK_LINE_FRAG,
      attributes: [
        'a_barIndex',
        'a_value',
        'a_prevBarIndex',
        'a_prevValue',
        'a_nextBarIndex',
        'a_nextValue',
        'a_side',
      ],
      shape: 'strip',
    })
  }

  draw(
    first: number,
    count: number,
    color: Rgba,
    halfLineWidth: number,
    viewport: ViewportUniforms,
  ): void {
    if (count < 4) return
    this.use(viewport)
    this.gl.uniform4fv(this.uniform('u_color'), color)
    this.gl.uniform1f(this.uniform('u_halfLineWidth'), halfLineWidth)
    this.drawItems(first, count)
  }
}
