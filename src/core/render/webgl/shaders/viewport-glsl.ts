/**
 * From the numbers in a buffer to clip space, for every shader that draws bars.
 *
 * A bar comes in as its index and a price as its value on the scale (see
 * `ViewportUniforms`), so moving or zooming the chart is a new factor and offset.
 */
export const VIEWPORT_UNIFORMS_GLSL = `
uniform float u_xScale;
uniform float u_xOffset;
uniform float u_yScale;
uniform float u_yOffset;
uniform float u_viewportW;
uniform float u_viewportH;

// Snap an NDC coordinate to the nearest physical pixel center.
// NDC [-1,1] -> pixel [0, viewport] -> floor + 0.5 -> back to NDC.
float snapX(float ndcX) {
  float px = (ndcX * 0.5 + 0.5) * u_viewportW;
  px = floor(px) + 0.5;
  return (px / u_viewportW) * 2.0 - 1.0;
}

float snapY(float ndcY) {
  float py = (ndcY * 0.5 + 0.5) * u_viewportH;
  py = floor(py) + 0.5;
  return (py / u_viewportH) * 2.0 - 1.0;
}

// Not clamped to the plot: the GPU clips, and a line that leaves through the
// top has to keep its angle until it does.
float valueToNdcY(float value) {
  return value * u_yScale + u_yOffset;
}

float indexToNdcX(float idx) {
  return idx * u_xScale + u_xOffset;
}
`
