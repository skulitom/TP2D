import { colors, sprites } from '../art/enemies.ts'
import { fighter, thrusters } from '../art/pixels.ts'
import { placeLabel, type Rect, type Side } from './layout.ts'
import { BOMB_RADIUS, NOVA_CHARGE, type Point, type Run, type Target } from './run.ts'

const TAU = Math.PI * 2
const cyan = '#48eeff'
const gold = '#ffdf54'
const white = '#ffffff'

type Fx = Point & {
  type: 'spark' | 'laser' | 'ring' | 'points'
  color: string
  age: number
  duration: number
  radius: number
  angle: number
  text?: string
}

type Label = {
  el: HTMLDivElement
  prefix: HTMLElement
  rest: HTMLElement
  side?: Side
}

function center(p: Rect) {
  return { x: p.x + p.w / 2, y: p.y + p.h / 2 }
}

export class Arena {
  private ctx: CanvasRenderingContext2D
  private field: HTMLElement
  private labels = new Map<Target, Label>()
  private effects: Fx[] = []
  private width = 0
  private height = 0
  private unit = 1
  private fontSize = 14
  private rx = 1
  private ry = 1
  private time = 0
  private angle = 0
  private aim = 0
  private firing = 0
  private damaged = 0
  private errored = 0
  private shake = 0
  private dpr = 1
  private stars = Array.from({ length: 145 }, () => ({
    x: Math.random(), y: Math.random(), distance: Math.random(),
  }))

  constructor(field: HTMLElement) {
    this.field = field
    this.ctx = field.querySelector('canvas')!.getContext('2d')!
  }

  private resize() {
    const w = this.field.clientWidth
    const h = this.field.clientHeight
    const ratio = Math.min(devicePixelRatio, 2)
    if (w === this.width && h === this.height && this.dpr === ratio) return
    this.dpr = ratio
    this.width = w
    this.height = h
    this.ctx.canvas.width = Math.round(w * ratio)
    this.ctx.canvas.height = Math.round(h * ratio)
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    this.ctx.imageSmoothingEnabled = false
    this.unit = Math.max(.68, Math.min(w / 298, h / 217, 4))
    this.fontSize = Math.round(Math.max(10, Math.min(w / 25, h / 15, this.unit * 6.7 + 6, 28)))
    this.rx = Math.max(w * .1, Math.min(w * .5 - 25 * this.unit, h * 1.85))
    this.ry = Math.max(h * .28, h * .5 - 18 * this.unit - this.fontSize * 1.65)
    this.field.style.fontSize = this.fontSize + 'px'
    for (const label of this.labels.values()) label.side = undefined
  }

  reset() {
    this.effects.length = 0
    for (const label of this.labels.values()) label.el.remove()
    this.labels.clear()
    this.aim = this.angle = this.shake = this.damaged = this.firing = this.errored = this.time = 0
    this.field.removeAttribute('data-flash')
  }

  private box(t: Target, frame: number): Rect {
    const sprite = sprites[t.kind][frame % sprites[t.kind].length]
    const bob = Math.sin(this.time * 3 + t.id) * this.unit
    const scale = this.unit * (t.kind === 'boss' ? 1.34 : t.kind === 'bomb' ? .9 : 1)
    const w = Math.round(sprite.width * scale)
    const h = Math.round(sprite.height * scale)
    return {
      x: Math.round(this.width / 2 + t.x * this.rx - w / 2),
      y: Math.round(this.height / 2 + t.y * this.ry - h / 2 + bob),
      w, h,
    }
  }

  private glow(x: number, y: number, radius: number, color: string) {
    const ctx = this.ctx
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, 'transparent')
    ctx.fillStyle = gradient
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }

  private ring(x: number, y: number, rx: number, ry: number, color: string, width: number, dash = 0) {
    const ctx = this.ctx
    ctx.strokeStyle = color
    ctx.lineWidth = width
    if (dash) ctx.setLineDash([dash, dash * 1.7])
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU)
    ctx.stroke()
    if (dash) ctx.setLineDash([])
  }

  private drawShip(run: Run) {
    const ctx = this.ctx
    const x = this.width / 2
    const y = this.height / 2
    const u = this.unit
    const size = u * 36
    const lit = this.damaged > 0 ? '#ff475a' : run.charge === NOVA_CHARGE ? gold : cyan
    ctx.save()
    ctx.translate(Math.round(x), Math.round(y))
    this.glow(0, 0, size * 1.24, lit + '4a')
    this.ring(0, 0, size * .78, size * .78, lit + '57', 1.2)
    ctx.save()
    ctx.rotate(this.time * .2)
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2)
      ctx.strokeStyle = lit + 'bc'
      ctx.lineWidth = Math.max(1, u * .92)
      ctx.beginPath()
      ctx.arc(0, 0, size * .785, -.24, .24)
      ctx.stroke()
    }
    ctx.restore()
    ctx.rotate(this.angle)
    if (this.damaged > 0) ctx.globalAlpha = .72
    this.glow(0, size * .45, size * .45, '#07c4ff66')
    ctx.drawImage(thrusters[Math.floor(this.time * 12) % 2], -size / 2, size * .425, size, size * .25)
    ctx.drawImage(fighter, -size / 2, -size * .425, size, size * .85)
    if (this.firing > .07) this.glow(0, -size * .4, size * .22, '#fff')
    ctx.restore()
  }

  private drawStars() {
    const ctx = this.ctx
    const size = Math.max(1, this.unit * .8)
    for (const star of this.stars) {
      const x = star.x * this.width
      const y = (star.y * this.height + this.time * star.distance * 14) % this.height
      ctx.fillStyle = star.distance > .72 ? '#e4f7ff' : '#8498eb'
      ctx.globalAlpha = star.distance * .68 + Math.sin(this.time + star.x * 47) * .12 + .12
      const s = star.distance > .75 ? size : size * .6
      ctx.fillRect(Math.floor(x), Math.floor(y), s, s)
    }
    ctx.globalAlpha = 1
  }

  private drawTarget(t: Target, body: Rect, frame: number, active: boolean, calm: boolean) {
    const ctx = this.ctx
    const color = colors[t.kind]
    const { x, y } = center(body)
    const w = body.w
    const u = this.unit
    const sprite = sprites[t.kind][frame % sprites[t.kind].length]
    this.glow(x, y, w * .87, color + (active ? '80' : '46'))
    if (active) {
      ctx.strokeStyle = this.errored > 0 ? '#ff3c60' : cyan
      ctx.lineWidth = Math.max(u, 1.6)
      ctx.save()
      ctx.translate(x, y)
      const r = w * .56
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2)
        ctx.beginPath()
        ctx.moveTo(r * .54, r)
        ctx.lineTo(r, r)
        ctx.lineTo(r, r * .54)
        ctx.stroke()
      }
      ctx.restore()
    }
    if (!calm && t.age < .24) {
      ctx.globalAlpha = 1 - t.age / .24
      this.ring(x, y, w * .7, w * .7, color, 1.5 * u)
      ctx.globalAlpha = Math.min(1, .48 + t.age * 4)
    }
    if (t.kind === 'bomb') {
      const pulse = Math.sin(this.time * (t.lifetime - t.age < 2 ? 15 : 5))
      ctx.globalAlpha = calm ? .55 : .75 + pulse * .25
      this.ring(x, y, w * .68, w * .68, gold, 1.6, u * 2)
      ctx.globalAlpha = 1
    }
    if (Math.hypot(t.x, t.y) < .35 && t.kind !== 'bomb') {
      this.ring(x, y, w * .69, w * .69, '#ff385fca', 2, 3)
    }
    ctx.drawImage(sprite, body.x, body.y, w, body.h)
    ctx.globalAlpha = 1
  }

  private addLabel(t: Target): Label {
    const el = document.createElement('div')
    const prefix = document.createElement('span')
    const rest = document.createElement('span')
    el.append(prefix, rest)
    el.className = 'target ' + t.kind
    el.style.setProperty('--tint', colors[t.kind])
    el.dataset.word = t.word
    this.field.append(el)
    const label = { el, prefix, rest }
    this.labels.set(t, label)
    return label
  }

  private drawLabels(run: Run, bodies: Rect[]) {
    const taken: Rect[] = []
    for (const [t, label] of this.labels) {
      if (!run.targets.includes(t)) {
        this.labels.delete(t)
        label.el.remove()
      }
    }
    const sorted = run.targets.map((t, i) => ({ t, body: bodies[i] }))
    sorted.sort((a, b) => Number(b.t === run.lock) - Number(a.t === run.lock) || a.t.id - b.t.id)
    for (const { t, body } of sorted) {
      const label = this.labels.get(t) ?? this.addLabel(t)
      const { el, prefix, rest } = label
      const text = t.word.slice(t.typed)
      if (rest.textContent !== text) {
        prefix.textContent = t.word.slice(0, t.typed)
        rest.textContent = text
      }
      const active = run.lock === t
      el.classList.toggle('locked', active)
      el.classList.toggle('wrong', active && this.errored > 0)
      const size = this.fontSize
      const w = Math.ceil((t.word.length + 1.15) * size)
      const h = Math.ceil(1.84 * size)
      const { rect, side } = placeLabel(body, w, h, this.width, this.height, bodies, taken, label.side)
      label.side = side
      taken.push(rect)
      el.style.width = w + 'px'
      el.style.height = h + 'px'
      el.style.transform = 'translate(' + rect.x + 'px,' + rect.y + 'px)'
    }
  }

  private addFx(type: Fx['type'], p: Point, color: string, duration: number, radius = 0, angle = 0, text?: string) {
    this.effects.push({ type, x: p.x, y: p.y, color, age: 0, duration, radius, angle, text })
  }

  private explode(p: Point, color: string, count: number, calm: boolean) {
    if (calm) return
    for (let i = 0; i < count; i++) {
      this.addFx('spark', p, i % 3 === 0 ? white : color, .2 + Math.random() * .45, 9 + Math.random() * 28, Math.random() * TAU)
    }
  }

  private takeEvents(run: Run, calm: boolean) {
    for (const event of run.events) {
      switch (event.type) {
        case 'shot':
          this.aim = Math.atan2(event.target.x * this.rx, -event.target.y * this.ry)
          this.firing = .18
          this.errored = 0
          this.addFx('laser', event.target, event.target.kind === 'bomb' ? gold : cyan, .14)
          this.explode(event.target, cyan, 4, calm)
          break
        case 'kill': {
          const t = event.target
          const color = colors[t.kind]
          this.explode(t, color, t.kind === 'boss' ? 62 : 22, calm)
          this.addFx('points', t, gold, .68, 0, 0, '+' + event.points)
          this.addFx('ring', t, color, .33, .1)
          break
        }
        case 'detonate':
          this.addFx('ring', event.target, gold, .54, BOMB_RADIUS)
          this.explode(event.target, gold, 45, calm)
          this.shake = .15
          break
        case 'nova':
          this.addFx('ring', { x: 0, y: 0 }, cyan, .6, 1.5)
          this.explode({ x: 0, y: 0 }, cyan, 65, calm)
          this.shake = .2
          break
        case 'miss':
          this.errored = .2
          break
        case 'damage':
          this.explode(event.target, '#ff556b', 20, calm)
          this.shake = .23
          this.damaged = .65
          if (run.health === 0) {
            const ship = { x: 0, y: 0 }
            this.explode(ship, cyan, 60, calm)
            this.explode(ship, '#ff9650', 45, calm)
            this.addFx('ring', ship, '#ffca7a', .55, .42)
          }
          break
      }
    }
  }

  private drawEffects(dt: number, calm: boolean) {
    const ctx = this.ctx
    const u = this.unit
    const cx = this.width / 2
    const cy = this.height / 2
    for (const f of this.effects) {
      const p = f.age / f.duration
      const x = f.x * this.rx + cx
      const y = f.y * this.ry + cy
      ctx.globalAlpha = 1 - p
      ctx.fillStyle = f.color
      if (f.type === 'spark') {
        const k = u * f.radius * (1 - (1 - p) ** 3)
        const size = u * (1.9 - p)
        ctx.fillRect(Math.round(x + Math.cos(f.angle) * k), Math.round(y + Math.sin(f.angle) * k), size, size)
      } else if (f.type === 'laser') {
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(x, y)
        ctx.strokeStyle = f.color + '4c'
        ctx.lineWidth = u * 5.5
        ctx.stroke()
        ctx.strokeStyle = f.color
        ctx.lineWidth = u * 2
        ctx.stroke()
        ctx.strokeStyle = white
        ctx.lineWidth = Math.max(1, u * .9)
        ctx.stroke()
      } else if (f.type === 'ring') {
        const k = f.radius * (calm ? 1 : Math.max(.03, 1 - (1 - p) ** 2))
        if (f.radius < .5) {
          this.ring(x, y, 195 * u * k, 195 * u * k, f.color, u * (3 - 2 * p))
        } else {
          this.ring(x, y, this.rx * k, this.ry * k, f.color, u * (3 - 2 * p))
        }
      } else if (f.type === 'points') {
        ctx.globalAlpha = Math.min(1, (1 - p) * 2)
        ctx.font = this.fontSize * .77 + 'px "Press Start 2P", monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(f.text!, x, y - (calm ? 0 : p * 18 * u))
      }
      f.age += dt
    }
    this.effects = this.effects.filter(f => f.age < f.duration)
    ctx.globalAlpha = 1
  }

  draw(run: Run, dt: number, calm: boolean) {
    this.resize()
    if (this.width <= 0 || this.height <= 0) return
    this.takeEvents(run, calm)
    this.time += calm ? 0 : dt
    this.firing -= dt
    this.damaged -= dt
    this.errored -= dt
    this.shake -= dt
    if (run.lock) this.aim = Math.atan2(run.lock.x * this.rx, -run.lock.y * this.ry)
    const change = this.aim - this.angle
    this.angle += Math.atan2(Math.sin(change), Math.cos(change)) * (calm ? 1 : 1 - Math.exp(-dt * 34))
    const flash = this.damaged > .39 ? 'hit' : this.errored > 0 ? 'miss' : ''
    if (this.field.dataset.flash !== flash) this.field.dataset.flash = flash

    const ctx = this.ctx
    ctx.clearRect(0, 0, this.width, this.height)
    ctx.save()
    if (this.shake > 0 && !calm) {
      const k = this.shake * this.unit * 12
      ctx.translate((Math.random() - .5) * k, (Math.random() - .5) * k)
    }
    this.drawStars()
    const frame = Math.floor(this.time * 3)
    const bodies = run.targets.map(t => this.box(t, frame))
    const bomb = run.targets.find(t => t.kind === 'bomb')
    if (bomb) {
      this.ring(this.width / 2 + this.rx * bomb.x, this.height / 2 + this.ry * bomb.y,
        Math.abs(this.rx * BOMB_RADIUS), Math.abs(this.ry * BOMB_RADIUS), '#ffde495c', 1.8, 5)
    }
    this.drawEffects(dt, calm)
    if (run.health > 0) this.drawShip(run)
    run.targets.forEach((t, i) => this.drawTarget(t, bodies[i], frame, t === run.lock, calm))
    ctx.restore()
    const size = this.unit * 44
    bodies.push({ x: (this.width - size) / 2, y: (this.height - size) / 2, w: size, h: size })
    this.drawLabels(run, bodies)
  }
}
