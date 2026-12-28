import { advanced, bosses, letters, long, medium, short } from './words.ts'

export const levels = ['Easy', 'Normal', 'Hard'] as const
export type Level = typeof levels[number]
export type Kind = 'scout' | 'hunter' | 'guardian' | 'boss' | 'bomb'
export interface Point { x: number; y: number }

export interface Target extends Point {
  id: number
  kind: Kind
  word: string
  typed: number
  age: number
  lifetime: number
  children: number
}

export type GameEvent =
  | { type: 'shot'; target: Target }
  | { type: 'kill'; target: Target; points: number }
  | { type: 'damage'; target: Target }
  | { type: 'detonate'; target: Target }
  | { type: 'miss' | 'nova' | 'clear' | 'wave' | 'boss' | 'power' | 'over' | 'bomb' }

export const MAX_HEALTH = 5
export const NOVA_CHARGE = 40
export const BOMB_RADIUS = 0.88
export const TURN_SECONDS = 60
export const MAX_TARGETS = 8
const COLLISION = 0.15
const RECOVERY_SECONDS = .65
const HZ = 60
const STEP = 1 / HZ

const speed: Record<Level, number> = { Easy: 0.71, Normal: 1, Hard: 1.34 }
const bonus: Record<Kind, number> = { scout: 0, hunter: 50, guardian: 100, boss: 500, bomb: 100 }

export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

// The seed follows a party through all turns. Art and sound never consume this RNG.
function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export class Run {
  readonly level: Level
  readonly timed: boolean
  readonly targets: Target[] = []
  readonly events: GameEvent[] = []
  phase: 'active' | 'break' | 'over' = 'active'
  wave = 1
  score = 0
  health = MAX_HEALTH
  hits = 0
  misses = 0
  streak = 0
  bestStreak = 0
  enemies = 0
  charge = 0
  private ticks = 0
  intermission = 0
  lock: Target | null = null
  private mistakes = 0
  private random: () => number
  private serial = 0
  private spawned = 0
  private spawnIn = 0
  private bombDropped = false
  private accumulated = 0
  private activeTime = 0
  private recoveryUntil = 0
  private recent: string[] = []

  constructor(level: Level = 'Normal', seed = Date.now(), timed = false) {
    this.level = level
    this.random = randomSequence(seed)
    this.timed = timed
    this.beginWave()
  }

  get elapsed() { return this.ticks / HZ }
  get canNova() {
    return this.phase === 'active' && this.charge === NOVA_CHARGE
      && this.targets.some(t => t.kind !== 'bomb' && t.kind !== 'boss')
  }
  get multiplier() { return Math.min(5, 1 + Math.floor(this.streak / 4)) }
  get accuracy() { return this.hits + this.misses === 0 ? 100 : Math.round(100 * this.hits / (this.hits + this.misses)) }
  get wpm() { return Math.round(12 * this.hits / Math.max(1, this.activeTime)) }
  get timeLeft() { return Math.max(0, Math.ceil(TURN_SECONDS - this.elapsed)) }
  get waveSize() { return Math.min(24, 8 + this.wave) }
  get waveProgress() {
    return (this.spawned - this.targets.filter(t => t.kind !== 'bomb' && t.id > 0).length) / this.waveSize
  }

  private get interval() {
    return Math.max(0.68, 1.98 * Math.pow(0.913, this.wave - 1)) / speed[this.level]
  }

  private beginWave() {
    this.phase = 'active'
    this.spawned = 0
    this.bombDropped = false
    this.spawnIn = this.interval
    // A recognizable opening formation, already in range on the very first frame.
    const slots = [{ x: -.65, y: -.64 }, { x: .61, y: -.75 }, { x: .72, y: .54 }, { x: -.48, y: .81 }]
    if (this.wave === 1) slots.forEach(pos => this.spawn(pos))
    else {
      this.events.push({ type: 'wave' })
      this.spawn()
      this.spawn()
      this.spawn()
    }
  }

  private chooseWord(bank: string[]) {
    // No two live targets share a first key, so the first hit always has
    // exactly one meaning, including when a boss spawns more scouts.
    const used = new Set(this.targets.map(t => t.word[0]))
    const available = bank.filter(word => !used.has(word[0]) && !this.recent.includes(word))
    const choices = available.length ? available : bank.filter(word => !used.has(word[0]))
    const word = choices[Math.floor(this.random() * choices.length)]
    this.recent.push(word)
    if (this.recent.length > 16) this.recent.shift()
    return word
  }

  private bank() {
    if (this.wave % 3 === 0 && this.spawned === 0) return bosses
    if (this.wave === 1 && this.spawned < 4) return [short, letters, medium, letters][this.spawned]
    const step = this.wave + (this.level === 'Easy' ? -2 : this.level === 'Hard' ? 2 : 0)
    const r = this.random()
    if (r < Math.max(0.13, 0.39 - step * 0.04)) return letters
    if (step >= 5 && r > Math.max(0.47, 1.14 - step * 0.05)) return advanced
    if (step >= 2 && r > Math.max(0.25, 0.96 - step * 0.105)) return long
    if (r > Math.max(0.18, 0.75 - step * 0.065)) return medium
    return short
  }

  private lane(): Point {
    // Sample the perimeter and prefer empty approaches. Coordinates are in
    // arena units, so changing window size cannot change a target's deadline.
    let best = { x: 0, y: -1 }
    let separation = -1
    const offset = this.random() * 2 * Math.PI
    for (let i = 0; i < 16; i++) {
      const angle = offset + i * Math.PI / 8
      const x = Math.cos(angle)
      const y = Math.sin(angle)
      const scale = 0.97 / Math.max(Math.abs(x), Math.abs(y))
      const p = { x: x * scale, y: y * scale }
      const space = Math.min(1.1, ...this.targets.map(t => distance(p, t)))
      if (space > separation) {
        best = p
        separation = space
      }
    }
    return best
  }

  private spawn(pos?: Point, from?: Target) {
    const bank = from ? letters : this.bank()
    const word = this.chooseWord(bank)
    const kind = bank === bosses ? 'boss' : word.length === 1 ? 'scout' : word.length < 5 ? 'hunter' : 'guardian'
    const travel = Math.max(3.55, 8.2 * Math.pow(.935, this.wave - 1))
      + (this.wave === 1 && this.spawned < 4 ? 2 : 0)
    const lifetime = (travel + word.length * .51 + (kind === 'boss' ? 3 : 0)) / speed[this.level]
    const position = pos ?? this.lane()
    // A scout born near a corner may start outside the parent's lane.
    const scale = Math.max(1, Math.abs(position.x) / .97, Math.abs(position.y) / .97)
    const id = ++this.serial
    this.targets.push({
      x: position.x / scale, y: position.y / scale, id: from ? -id : id,
      word, kind, age: 0, typed: 0, children: 0,
      lifetime: from ? lifetime * .7 : lifetime,
    })
    if (!from) this.spawned++
    if (kind === 'boss') this.events.push({ type: 'boss' })
  }

  private dropBomb() {
    // Check two rings of candidate locations. Keep the pickup clear of both
    // current sprites and the paths they will follow toward the player.
    let position = { x: 0, y: 0 }
    let best = -Infinity
    const offset = this.random() * Math.PI * 2
    for (let i = 0; i < 32; i++) {
      const angle = offset + i * Math.PI / 8
      const radius = i < 16 ? .52 : .82
      const p = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
      let clearance = .45
      let nearby = 0
      for (const t of this.targets) {
        if (distance(p, t) <= BOMB_RADIUS) nearby++
        const fraction = Math.min(1, Math.max(0, (p.x * t.x + p.y * t.y) / (t.x ** 2 + t.y ** 2)))
        clearance = Math.min(clearance, distance(p, { x: t.x * fraction, y: t.y * fraction }))
      }
      const rank = nearby ? clearance * 10 + Math.min(nearby, 3) * .4 : -1
      if (rank > best) {
        best = rank
        position = p
      }
    }
    this.targets.push({
      id: ++this.serial, kind: 'bomb', word: String(1 + Math.floor(this.random() * 9)),
      ...position, age: 0, lifetime: 6, children: 0, typed: 0,
    })
    this.bombDropped = true
    this.events.push({ type: 'bomb' })
  }

  release() {
    if (this.lock) this.lock.typed = 0
    this.lock = null
    this.mistakes = 0
  }

  fire(key: string) {
    if (this.phase !== 'active') return
    if (key === 'Backspace') return this.release()
    if (key === ' ') {
      if (this.canNova) {
        this.charge = 0
        this.events.push({ type: 'nova' })
        for (const t of [...this.targets]) {
          if (t.kind !== 'bomb' && t.kind !== 'boss') this.destroy(t)
        }
      }
      return
    }
    if (!/^[a-zA-Z0-9]$/.test(key)) return
    const letter = key.toUpperCase()
    const direct = this.targets.find(t => t.word[0] === letter)
    const target = direct?.kind === 'bomb' ? direct : this.lock ?? direct
    if (!target || target.word[target.typed] !== letter) {
      this.misses++
      this.streak = 0
      if (this.lock && ++this.mistakes >= 3) this.release()
      this.events.push({ type: 'miss' })
      return
    }
    this.hits++
    this.mistakes = 0
    this.events.push({ type: 'shot', target })
    if (target.kind === 'bomb') {
      this.remove(target)
      this.score += bonus.bomb * this.multiplier
      this.events.push({ type: 'detonate', target })
      for (const t of [...this.targets]) {
        if (distance(t, target) <= BOMB_RADIUS) this.destroy(t)
      }
      return
    }

    target.typed++
    if (target.typed === target.word.length) {
      if (this.charge < NOVA_CHARGE) {
        this.charge = Math.min(NOVA_CHARGE, this.charge + target.word.length)
        if (this.charge === NOVA_CHARGE) this.events.push({ type: 'power' })
      }
      this.destroy(target)
    } else {
      this.lock = target
    }
  }

  private remove(target: Target) {
    if (this.lock === target) this.release()
    this.targets.splice(this.targets.indexOf(target), 1)
  }

  private destroy(target: Target) {
    const points = (bonus[target.kind] + 50 * target.word.length) * this.multiplier
    this.score += points
    this.enemies++
    this.bestStreak = Math.max(this.bestStreak, ++this.streak)
    this.remove(target)
    this.events.push({ type: 'kill', target, points })
  }

  advance(seconds: number) {
    this.accumulated += seconds
    while (this.accumulated + 1e-9 >= STEP && this.phase !== 'over') {
      this.accumulated -= STEP
      this.update()
    }
  }

  private finish() {
    this.phase = 'over'
    this.release()
    this.events.push({ type: 'over' })
  }

  private update() {
    this.ticks++
    if (this.timed && this.elapsed >= TURN_SECONDS) return this.finish()
    if (this.phase === 'break') {
      this.intermission -= STEP
      if (this.intermission <= 0) {
        this.wave++
        this.beginWave()
      }
      return
    }
    this.activeTime += STEP
    for (const t of [...this.targets]) {
      t.age += STEP
      if (t.kind === 'bomb') {
        if (t.age >= t.lifetime) this.remove(t)
        continue
      }
      // Even a perfectly synchronized group must allow a reaction between hits.
      if (this.ticks < this.recoveryUntil) continue
      if (t.kind === 'boss' && t.children < 2 && t.age >= 3 * (t.children + 1)
        && this.targets.length < MAX_TARGETS) {
        const direction = ++t.children === 1 ? 1 : -1
        this.spawn({ x: t.x * .8 + t.y * .49 * direction, y: t.y * .8 - t.x * .49 * direction }, t)
      }
      const step = STEP * (this.lock === t ? .5 : 1) / t.lifetime
      const radius = Math.hypot(t.x, t.y)
      if (radius <= step + COLLISION) {
        this.health = Math.max(0, this.health - (t.kind === 'boss' ? 2 : 1))
        this.streak = 0
        this.recoveryUntil = this.ticks + Math.round(RECOVERY_SECONDS * HZ)
        this.events.push({ type: 'damage', target: t })
        this.remove(t)
        if (!this.health) return this.finish()
      } else {
        t.x -= t.x * step / radius
        t.y -= t.y * step / radius
      }
    }

    const remaining = this.targets.filter(t => t.kind !== 'bomb').length
    if (this.spawned >= this.waveSize && remaining === 0) {
      this.targets.length = 0
      this.phase = 'break'
      this.intermission = 2
      this.events.push({ type: 'clear' })
      return
    }
    this.spawnIn -= STEP
    if (this.spawned < this.waveSize && remaining < MAX_TARGETS && (this.spawnIn <= 0 || remaining < 2)) {
      this.spawn()
      this.spawnIn = this.interval
    }
    if (!this.bombDropped && this.spawned >= Math.ceil(this.waveSize * .55) && this.targets.length >= 2) {
      this.dropBomb()
    }
  }
}
