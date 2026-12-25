import { Color, Matrix4, Vector3, type BufferGeometry } from 'three'

/**
 * A small 3D renderer in plain code, for browsers without WebGL. It draws the same models from the same camera as
 * the real 3D view. Each triangle gets one colour, worked out once, so turning the view only has to fill pixels.
 */
export interface Solid {
  /** Three corners for each triangle, in metres, in world space. */
  at: Float32Array
  /** One packed ABGR colour for each triangle. */
  colour: Uint32Array
  /** 1 is solid. Less lets what is behind show through. */
  opacity: number
  /** What the cursor finds here. 0 is nothing. */
  id: number
  /** Draw the inside instead of the outside, so a wall in front of the load is left out. */
  inside?: boolean
}
export interface Ink {
  /** Two ends for each line. */
  at: Float32Array
  colour: string
  opacity: number
  /** Shows through whatever is in front of it. */
  through?: boolean
}
export interface Frame { width: number; height: number; colour: Uint32Array; depth: Float32Array; ids: Uint16Array }

export const newFrame = (width: number, height: number): Frame => ({
  width, height, colour: new Uint32Array(width * height), depth: new Float32Array(width * height), ids: new Uint16Array(width * height),
})

const pack = (r: number, g: number, b: number, a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0

// The lights of BlueprintLights, and the tone curve the real view uses, so the colours match.
const SKY = new Color('#d9ccff'), GROUND = new Color('#3b1766')
const SUN = { to: new Vector3(4, 9, 6).normalize(), colour: new Color('#f4efff'), power: 1.9 }
const BACK = { to: new Vector3(-6, 3, -5).normalize(), colour: new Color('#ff6fd0'), power: 1.1 }
const SIDE = new Color('#6ee7ff')
const curve = (v: number) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081)
const clamp = (v: number) => Math.min(1, Math.max(0, v))

function tone(r: number, g: number, b: number): number {
  r /= 0.6; g /= 0.6; b /= 0.6
  const x = curve(0.59719 * r + 0.35458 * g + 0.04823 * b)
  const y = curve(0.076 * r + 0.90834 * g + 0.01566 * b)
  const z = curve(0.0284 * r + 0.13383 * g + 0.83777 * b)
  const out = new Color(clamp(1.60475 * x - 0.53108 * y - 0.07367 * z), clamp(-0.10208 * x + 1.10813 * y - 0.00605 * z), clamp(-0.00327 * x - 0.07276 * y + 1.07602 * z)).convertLinearToSRGB()
  return pack(Math.round(clamp(out.r) * 255), Math.round(clamp(out.g) * 255), Math.round(clamp(out.b) * 255))
}

export interface Look { color: string; emissive?: string; glow?: number; opacity?: number }

/** Lights a shape and moves it to its place. `span` is the size the lights are set for. */
export function solid(geometry: BufferGeometry, place: Matrix4, look: Look, span: number, more: { id?: number; opacity?: number; inside?: boolean } = {}): Solid {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  const p = g.getAttribute('position')
  const at = new Float32Array(p.count * 3)
  const colour = new Uint32Array(p.count / 3)
  const base = new Color(look.color), glow = new Color(look.emissive ?? '#000').multiplyScalar(look.glow ?? 1)
  const v = [new Vector3(), new Vector3(), new Vector3()], n = new Vector3(), edge = new Vector3(), lamp = new Vector3()
  for (let t = 0; t < colour.length; t++) {
    for (let i = 0; i < 3; i++) v[i].fromBufferAttribute(p, t * 3 + i).applyMatrix4(place).toArray(at, t * 9 + i * 3)
    n.subVectors(v[1], v[0]).cross(edge.subVectors(v[2], v[0])).normalize()
    if (more.inside) n.negate()
    // Measured from one spot for the whole plane, so the triangles of a flat panel do not show.
    lamp.set(-span, span * 0.5, span).sub(edge.copy(n).multiplyScalar(n.dot(v[0])))
    const near = Math.max(0.01, lamp.lengthSq())
    const up = n.y * 0.5 + 0.5
    const sun = Math.max(0, n.dot(SUN.to)) * SUN.power, back = Math.max(0, n.dot(BACK.to)) * BACK.power
    const side = (Math.max(0, n.dot(lamp.normalize())) * span * span * 2.4) / near
    const lit = (c: 'r' | 'g' | 'b') => (base[c] * ((GROUND[c] + (SKY[c] - GROUND[c]) * up) * 1.5 + SUN.colour[c] * sun + BACK.colour[c] * back + SIDE[c] * side)) / Math.PI + glow[c]
    colour[t] = tone(lit('r'), lit('g'), lit('b'))
  }
  return { at, colour, opacity: more.opacity ?? 1, id: more.id ?? 0, inside: more.inside }
}

/** Lines of a shape, moved to their place. */
export function ink(geometry: BufferGeometry, place: Matrix4, colour: string, opacity = 1, through = false): Ink {
  return { at: new Float32Array(geometry.getAttribute('position').clone().applyMatrix4(place).array), colour, opacity, through }
}

const NEAR = 0.05

/** Draws everything into the frame. `thick` is the width of a line in pixels. */
export function render(frame: Frame, view: Matrix4, solids: Solid[], inks: Ink[], thick = 1) {
  frame.colour.fill(0)
  frame.depth.fill(0)
  frame.ids.fill(0)
  const m = view.elements
  for (const s of solids) if (s.opacity >= 1) fill(frame, m, s)
  for (const i of inks) if (!i.through) stroke(frame, m, i, thick)
  for (const s of solids) if (s.opacity < 1) fill(frame, m, s)
  for (const i of inks) if (i.through) stroke(frame, m, i, thick)
}

/** Scratch: up to four corners in clip space (x, y, w), then on screen (x, y, 1/w). A triangle cut by the near plane can have four. */
const clip = new Float64Array(9), cut = new Float64Array(12)

function fill(f: Frame, m: number[], s: Solid) {
  for (let t = 0; t < s.colour.length; t++) {
    for (let i = 0; i < 3; i++) {
      const o = t * 9 + i * 3, x = s.at[o], y = s.at[o + 1], z = s.at[o + 2]
      clip[i * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]
      clip[i * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]
      clip[i * 3 + 2] = m[3] * x + m[7] * y + m[11] * z + m[15]
    }
    let n = 0
    const put = (x: number, y: number, w: number) => {
      cut[n * 3] = (x / w * 0.5 + 0.5) * f.width
      cut[n * 3 + 1] = (0.5 - y / w * 0.5) * f.height
      cut[n * 3 + 2] = 1 / w
      n++
    }
    for (let i = 0; i < 3; i++) {
      const a = i * 3, b = ((i + 1) % 3) * 3, wa = clip[a + 2], wb = clip[b + 2]
      if (wa >= NEAR) put(clip[a], clip[a + 1], wa)
      if (wa >= NEAR !== wb >= NEAR) {
        const k = (NEAR - wa) / (wb - wa)
        put(clip[a] + (clip[b] - clip[a]) * k, clip[a + 1] + (clip[b + 1] - clip[a + 1]) * k, NEAR)
      }
    }
    for (let i = 2; i < n; i++) triangle(f, 0, (i - 1) * 3, i * 3, s, s.colour[t])
  }
}

function triangle(f: Frame, a: number, b: number, c: number, s: Solid, colour: number) {
  const ax = cut[a], ay = cut[a + 1], bx = cut[b], by = cut[b + 1], cx = cut[c], cy = cut[c + 1]
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  // On screen y goes down, so an outside face has a negative area.
  if (area === 0 || area < 0 === Boolean(s.inside)) return
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(f.width - 1, Math.ceil(Math.max(ax, bx, cx)))
  const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(f.height - 1, Math.ceil(Math.max(ay, by, cy)))
  const ub = (cy - ay) / area, uc = -(by - ay) / area, vb = -(cx - ax) / area, vc = (bx - ax) / area
  const wa = cut[a + 2], wb = cut[b + 2] - wa, wc = cut[c + 2] - wa
  const whole = s.opacity >= 1
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5 - ay
    for (let x = x0, o = y * f.width + x0; x <= x1; x++, o++) {
      const px = x + 0.5 - ax
      const kb = px * ub + py * vb, kc = px * uc + py * vc
      if (kb < 0 || kc < 0 || kb + kc > 1) continue
      const depth = wa + kb * wb + kc * wc
      if (depth <= f.depth[o]) continue
      if (whole) { f.depth[o] = depth; f.colour[o] = colour; f.ids[o] = s.id } else f.colour[o] = blend(f.colour[o], colour, s.opacity)
    }
  }
}

function blend(under: number, over: number, k: number): number {
  const a = under >>> 24
  if (a === 0) return pack(over & 255, (over >> 8) & 255, (over >> 16) & 255, Math.round(k * 255))
  const mix = (shift: number) => Math.round(((under >> shift) & 255) * (1 - k) + ((over >> shift) & 255) * k)
  return pack(mix(0), mix(8), mix(16), Math.round(a + (255 - a) * k))
}

const hex = new Color()

function stroke(f: Frame, m: number[], line: Ink, thick: number) {
  hex.set(line.colour).convertLinearToSRGB()
  const colour = pack(Math.round(hex.r * 255), Math.round(hex.g * 255), Math.round(hex.b * 255))
  const end = (o: number) => {
    const x = line.at[o], y = line.at[o + 1], z = line.at[o + 2]
    return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[3] * x + m[7] * y + m[11] * z + m[15]]
  }
  for (let o = 0; o < line.at.length; o += 6) {
    let a = end(o), b = end(o + 3)
    if (a[2] < NEAR && b[2] < NEAR) continue
    if (a[2] < NEAR || b[2] < NEAR) {
      const k = (NEAR - a[2]) / (b[2] - a[2]), mid = a.map((v, i) => v + (b[i] - v) * k)
      if (a[2] < NEAR) a = mid; else b = mid
    }
    const ax = (a[0] / a[2] * 0.5 + 0.5) * f.width, ay = (0.5 - a[1] / a[2] * 0.5) * f.height
    const dx = (b[0] / b[2] * 0.5 + 0.5) * f.width - ax, dy = (0.5 - b[1] / b[2] * 0.5) * f.height - ay
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))))
    // Only the part on screen, or a line close to the camera would take a very long time.
    let k0 = 0, k1 = 1
    for (const [from, by, size] of [[ax, dx, f.width], [ay, dy, f.height]]) {
      if (by === 0) { if (from < 0 || from > size) k1 = -1; continue }
      const p = -from / by, q = (size - from) / by
      k0 = Math.max(k0, Math.min(p, q)); k1 = Math.min(k1, Math.max(p, q))
    }
    // Wide lines grow across their direction only, so a see-through line is not drawn over itself.
    const flat = Math.abs(dx) >= Math.abs(dy)
    for (let i = Math.ceil(k0 * steps); i <= k1 * steps; i++) {
      const k = i / steps
      // A little nearer than its face, so the face does not hide it.
      const depth = (1 / a[2] + (1 / b[2] - 1 / a[2]) * k) * 1.003
      const x = Math.floor(ax + dx * k - (flat ? 0 : (thick - 1) / 2)), y = Math.floor(ay + dy * k - (flat ? (thick - 1) / 2 : 0))
      for (let w = 0; w < thick; w++) {
        const px = flat ? x : x + w, py = flat ? y + w : y
        if (px < 0 || py < 0 || px >= f.width || py >= f.height) continue
        const at = py * f.width + px
        if (!line.through && depth <= f.depth[at]) continue
        f.colour[at] = line.opacity >= 1 ? colour : blend(f.colour[at], colour, line.opacity)
      }
    }
  }
}
