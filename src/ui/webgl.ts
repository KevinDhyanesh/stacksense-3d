/** Thrown by a 3D view whose WebGL stopped. Kept here, apart from the 3D code, so the start page stays a small download. */
export class ContextLost extends Error {}

/** Tries WebGL 2, which three.js needs, on a canvas of its own and gives it back at once. */
export function hasWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    const works = gl !== null && !gl.isContextLost()
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return works
  } catch {
    return false
  }
}
