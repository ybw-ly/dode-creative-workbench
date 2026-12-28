import type { Anchor } from '../types'

export function clamp01(n: number) {
  return Math.max(0, Math.min(1, n))
}

export function clampT(n: number) {
  return Math.max(0.04, Math.min(0.96, n))
}

/** 把卡片内的任意点吸附到最近的边上 */
export function anchorFromPoint(
  px: number,
  py: number,
  w: number,
  h: number,
): Anchor {
  const dl = px
  const dr = w - px
  const dt = py
  const db = h - py
  const m = Math.min(dl, dr, dt, db)
  if (m === dt) return { side: 'top', t: clampT(px / w) }
  if (m === db) return { side: 'bottom', t: clampT(px / w) }
  if (m === dl) return { side: 'left', t: clampT(py / h) }
  return { side: 'right', t: clampT(py / h) }
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** 锚点在画布坐标系里的绝对位置 */
export function anchorPoint(a: Anchor, r: Rect) {
  const t = clamp01(a.t)
  switch (a.side) {
    case 'top':
      return { x: r.x + r.w * t, y: r.y }
    case 'bottom':
      return { x: r.x + r.w * t, y: r.y + r.h }
    case 'left':
      return { x: r.x, y: r.y + r.h * t }
    default:
      return { x: r.x + r.w, y: r.y + r.h * t }
  }
}

/** 老数据没有锚点时：自动选朝向对方的那一边 */
export function autoAnchors(from: Rect, to: Rect): { from: Anchor; to: Anchor } {
  const fx = from.x + from.w / 2
  const fy = from.y + from.h / 2
  const tx = to.x + to.w / 2
  const ty = to.y + to.h / 2
  const dx = tx - fx
  const dy = ty - fy
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { from: { side: 'right', t: 0.5 }, to: { side: 'left', t: 0.5 } }
      : { from: { side: 'left', t: 0.5 }, to: { side: 'right', t: 0.5 } }
  }
  return dy >= 0
    ? { from: { side: 'bottom', t: 0.5 }, to: { side: 'top', t: 0.5 } }
    : { from: { side: 'top', t: 0.5 }, to: { side: 'bottom', t: 0.5 } }
}
