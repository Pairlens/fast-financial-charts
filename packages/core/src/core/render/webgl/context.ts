export type WebGLContext = {
  gl: WebGL2RenderingContext
  canvas: HTMLCanvasElement
  dpr: number
  isContextLost: boolean
}

export type ContextLossHandler = {
  onLost: () => void
  onRestored: () => void
  detach: () => void
}

/**
 * Gives the context of a closed chart back. A browser holds about 16 of them
 * and takes the oldest away for a new one, whether its chart is still on screen
 * or not; the ones of closed charts count until the garbage collector comes.
 */
export const releaseWebGLContext = ({ gl }: WebGLContext): void => {
  gl.getExtension('WEBGL_lose_context')?.loseContext()
}

export const createWebGLContext = (
  canvas: HTMLCanvasElement,
  enableHiDpi: boolean,
): WebGLContext => {
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  })

  if (!gl) {
    throw new Error('This chart needs WebGL2, which this browser has not got')
  }

  gl.enable(gl.BLEND)
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

  return {
    gl,
    canvas,
    dpr: enableHiDpi ? window.devicePixelRatio || 1 : 1,
    isContextLost: false,
  }
}

/**
 * Listen for WebGL context loss / restoration events.
 * On loss: suppress rendering. On restore: re-create programs and re-upload buffers.
 */
export const attachContextLossHandler = (
  context: WebGLContext,
  onRestored: () => void,
): ContextLossHandler => {
  const handleLost = (event: Event): void => {
    event.preventDefault() // allows restoration
    context.isContextLost = true
  }

  const handleRestored = (): void => {
    context.isContextLost = false
    // Re-enable blend state after context restore
    context.gl.enable(context.gl.BLEND)
    context.gl.blendFunc(context.gl.SRC_ALPHA, context.gl.ONE_MINUS_SRC_ALPHA)
    onRestored()
  }

  context.canvas.addEventListener('webglcontextlost', handleLost)
  context.canvas.addEventListener('webglcontextrestored', handleRestored)

  return {
    onLost: handleLost as () => void,
    onRestored: handleRestored,
    detach: () => {
      context.canvas.removeEventListener('webglcontextlost', handleLost)
      context.canvas.removeEventListener('webglcontextrestored', handleRestored)
    },
  }
}

export const resizeWebGLCanvas = (
  context: WebGLContext,
  width: number,
  height: number,
): void => {
  const pixelWidth = Math.max(1, Math.floor(width * context.dpr))
  const pixelHeight = Math.max(1, Math.floor(height * context.dpr))

  if (
    context.canvas.width !== pixelWidth ||
    context.canvas.height !== pixelHeight
  ) {
    context.canvas.width = pixelWidth
    context.canvas.height = pixelHeight
  }

  context.canvas.style.width = `${width}px`
  context.canvas.style.height = `${height}px`

  context.gl.viewport(0, 0, pixelWidth, pixelHeight)
}

export const clearWebGL = (
  context: WebGLContext,
  rgba: [number, number, number, number],
): void => {
  context.gl.clearColor(rgba[0], rgba[1], rgba[2], rgba[3])
  context.gl.clear(context.gl.COLOR_BUFFER_BIT)
}
