import type { Point } from './run.ts'

export interface Rect extends Point { w: number; h: number }
export type Side = 'top' | 'bottom' | 'left' | 'right'

function overlap(a: Rect, b: Rect) {
  const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return Math.max(0, x + 3) * Math.max(0, y + 3)
}

// Labels stay inside the playfield even when a long boss name spawns at a
// corner. Prefer their last side to avoid jitter as two targets pass.
export function placeLabel(
  body: Rect, w: number, h: number, width: number, height: number,
  bodies: Rect[], labels: Rect[], previous?: Side,
) {
  const cx = body.x + body.w / 2
  const cy = body.y + body.h / 2
  const gap = Math.max(3, Math.round(h * .2))
  const sides: Side[] = cy < height / 2
    ? ['top', 'bottom', 'left', 'right']
    : ['bottom', 'top', 'left', 'right']
  const test = (side: Side, offset: number) => {
    const vertical = side === 'bottom' || side === 'top'
    const x = vertical ? cx - w / 2 + offset : side === 'left' ? body.x - w - gap : body.x + body.w + gap
    const y = !vertical ? cy - h / 2 + offset : side === 'top' ? body.y - h - gap : body.y + body.h + gap
    const rect = {
      x: Math.max(1, Math.min(Math.round(x), width - w - 1)),
      y: Math.max(1, Math.min(Math.round(y), height - h - 1)), w, h,
    }
    const cost = labels.reduce((sum, label) => sum + overlap(label, rect) * 30, 0)
      + bodies.reduce((sum, b) => sum + overlap(b, rect), 0)
      + (side === previous ? -16 : sides.indexOf(side) * 4)
      + Math.abs(offset)
    return { side, rect, cost }
  }
  let best = test(sides[0], 0)
  if (best.cost > 0 || previous) {
    for (const side of sides) {
      const candidate = test(side, 0)
      if (candidate.cost < best.cost) best = candidate
    }
    if (best.cost > 30) {
      for (const side of sides) {
        for (const scale of [-1, 1, -2, 2]) {
          const other = test(side, scale * (h + gap))
          if (other.cost < best.cost) best = other
        }
      }
    }
  }
  return best
}
