import { fighter, thrusters } from './pixels.ts'

export function drawFighter(canvas: HTMLCanvasElement, frame = 0) {
  canvas.width = 40
  canvas.height = 44
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(fighter, 0, 0)
  ctx.drawImage(thrusters[frame % 2], 0, fighter.height)
}

export class Sky {
  private ctx: CanvasRenderingContext2D
  private stars = Array.from({ length: 130 }, () => ({
    x: Math.random(), y: Math.random() * 0.7,
    size: Math.random(), phase: Math.random() * Math.PI * 2,
  }))

  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
  }

  draw(time: number) {
    const ctx = this.ctx
    const w = ctx.canvas.clientWidth
    const h = ctx.canvas.clientHeight
    if (ctx.canvas.width !== w || ctx.canvas.height !== h) {
      ctx.canvas.width = w
      ctx.canvas.height = h
    }
    ctx.clearRect(0, 0, w, h)
    const size = Math.max(1, Math.round(h / 440))
    for (const star of this.stars) {
      const pulse = (Math.sin(time * 2.3 + star.phase) + 1) * 0.5
      ctx.fillStyle = star.phase > 5 ? '#ffb0fb' : '#cbefff'
      ctx.globalAlpha = (0.15 + pulse * 0.75) * star.size
      const x = Math.round(star.x * w)
      const y = Math.round(star.y * h)
      ctx.fillRect(x, y, size, size)
      if (star.size > 0.89 && pulse > 0.5) {
        const arm = Math.round((pulse > 0.86 ? 2 : 1) * size)
        ctx.fillRect(x, y - arm, size, size + 2 * arm)
        ctx.fillRect(x - arm, y, size + 2 * arm, size)
      }
    }
    ctx.globalAlpha = 1
    const period = 5.8
    const step = Math.floor(time / period)
    const t = time % period
    if (t > 1.1) return
    const x = (step % 2 === 0 ? 0.87 : 0.4) * w - t * h * 0.28
    const y = (step % 2 === 0 ? 0.17 : 0) * h + t * h * 0.14
    for (let i = 0; i < 32; i++) {
      ctx.globalAlpha = Math.min(1, t * 7, (1.1 - t) * 4) * (1 - i / 32)
      ctx.fillStyle = i < 3 ? '#ffffff' : '#a0baff'
      ctx.fillRect(Math.floor(x) + i * size * 2, Math.floor(y) - i * size, size * 2, size)
    }
    ctx.globalAlpha = 1
  }
}
