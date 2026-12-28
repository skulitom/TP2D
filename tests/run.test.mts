import test from 'node:test'
import assert from 'node:assert/strict'
import { BOMB_RADIUS, distance, levels, MAX_HEALTH, MAX_TARGETS, NOVA_CHARGE, Run, TURN_SECONDS, type Target } from '../src/game/run.ts'
import { advanced, bosses, letters, long, medium, short } from '../src/game/words.ts'

function type(run: Run, word: string) {
  for (const key of word.toLowerCase()) run.fire(key)
}

function sweep(run: Run) {
  for (const t of [...run.targets]) if (t.kind !== 'bomb') type(run, t.word)
}

function advanceWave(run: Run) {
  const wave = run.wave
  for (let i = 0; i < 120 && run.wave === wave; i++) {
    sweep(run)
    run.advance(.1)
  }
  assert.equal(run.wave, wave + 1)
}

test('all banks have enough distinct starting keys, and only typeable words', () => {
  for (const bank of [letters, short, medium, long, advanced, bosses]) {
    assert.ok(new Set(bank.map(word => word[0])).size > MAX_TARGETS)
    assert.equal(new Set(bank).size, bank.length)
    assert.ok(bank.every(word => /^[A-Z]{1,10}$/.test(word)))
  }
})

test('a lowercase hit on a single letter destroys it and charges Nova', () => {
  const game = new Run('Normal', 0)
  const target = game.targets.find(t => t.kind === 'scout')!
  type(game, target.word)
  assert.ok(!game.targets.includes(target))
  assert.equal(game.hits, 1)
  assert.equal(game.enemies, 1)
  assert.equal(game.score, 50)
  assert.equal(game.charge, 1)
  assert.equal(game.lock, null)
  assert.deepEqual(game.events.map(e => e.type), ['shot', 'kill'])
})

test('letters lock a word, mistakes do not switch targets, and three misses cancel', () => {
  const game = new Run('Easy', 300)
  const target = game.targets[0]
  const another = game.targets.find(t => t.word[0] !== target.word[1] && t !== target)!
  game.fire(target.word[0])
  assert.equal(game.lock, target)
  game.fire(another.word[0])
  game.fire(another.word[0])
  assert.equal(game.lock, target)
  assert.equal(target.typed, 1)
  game.fire(another.word[0])
  assert.equal(game.lock, null)
  assert.equal(target.typed, 0)
  assert.equal(game.misses, 3)
  assert.equal(game.accuracy, 25)
  type(game, target.word)
  assert.ok(!game.targets.includes(target))
  assert.equal(game.score, target.word.length * 50 + 50)
})

test('Backspace abandons a word without giving extra points or charge', () => {
  const game = new Run('Normal', 100)
  for (let i = 0; i < 50; i++) {
    game.fire(game.targets[0].word[0])
    game.fire('Backspace')
  }
  assert.equal(game.targets[0].typed, 0)
  assert.equal(game.charge, 0)
  assert.equal(game.score, 0)
  assert.equal(game.misses, 0)
  for (const input of ['ArrowUp', 'Enter', 'Escape', '#', 'A1', '', ' ']) game.fire(input)
  assert.equal(game.hits, 50)
  assert.equal(game.misses, 0)
})

test('a lock slows just the selected attacker', () => {
  const run = new Run('Normal', 9)
  const control = new Run('Normal', 9)
  run.fire(run.targets[0].word[0])
  run.advance(1)
  control.advance(1)
  assert.ok(Math.abs(run.targets[0].x) > Math.abs(control.targets[0].x))
  assert.deepEqual(run.targets[1], control.targets[1])
})

test('a four-kill streak raises the multiplier and a typo resets it', () => {
  const game = new Run('Normal', 30)
  sweep(game)
  assert.equal(game.multiplier, 2)
  assert.equal(game.bestStreak, 4)
  game.fire('0')
  assert.equal(game.multiplier, 1)
  assert.equal(game.bestStreak, 4)
})

test('blasts clear only their radius and preserve an outside lock', () => {
  const game = new Run('Normal', 87)
  game.advance(2.1)
  const bomb = game.targets.find(t => t.kind === 'bomb')!
  assert.ok(bomb)
  const near = game.targets.filter(t => t !== bomb && distance(t, bomb) <= BOMB_RADIUS)
  const far = game.targets.filter(t => t !== bomb && distance(t, bomb) > BOMB_RADIUS)
  assert.ok(near.length && far.length)
  const lock = far.find(t => t.word.length > 1)!
  assert.ok(lock)
  game.fire(lock.word[0])
  game.fire(bomb.word)
  assert.equal(game.lock, lock)
  assert.deepEqual(game.targets, far)
  assert.equal(game.enemies, near.length)
  assert.ok(game.score >= 150)
  assert.ok(game.events.some(e => e.type === 'detonate'))
  type(game, lock.word.slice(1))
  assert.equal(game.lock, null)
})

test('bomb expiry causes no damage and a spent digit cannot be used twice', () => {
  const game = new Run('Easy', 93)
  game.advance(3)
  const bomb = game.targets.find(t => t.kind === 'bomb')!
  game.advance(6.1)
  assert.ok(!game.targets.includes(bomb))
  assert.equal(game.health, MAX_HEALTH)
  game.fire(bomb.word)
  assert.equal(game.misses, 1)
})

test('Nova removes regular targets, but spares the boss and cannot recharge itself', () => {
  const game = new Run('Normal', 91)
  advanceWave(game)
  advanceWave(game)
  assert.equal(game.wave, 3)
  assert.equal(game.charge, NOVA_CHARGE)
  const boss = game.targets.find(t => t.kind === 'boss')!
  assert.ok(boss)
  game.fire(boss.word[0])
  game.fire(' ')
  assert.equal(game.lock, boss)
  assert.deepEqual(game.targets, [boss])
  assert.equal(game.charge, 0)
  game.advance(3.1)
  assert.equal(boss.children, 1)
  assert.ok(game.targets.some(t => t.id < 0 && t.kind === 'scout'))
  game.fire(' ')
  assert.ok(game.targets.length > 1)
  type(game, boss.word.slice(1))
  assert.ok(!game.targets.includes(boss))
  game.advance(3.3)
  assert.equal(boss.children, 1)
})

test('a final collision releases the lock and no more keys or time affect the result', () => {
  const run = new Run('Hard', 41)
  run.fire(run.targets[0].word[0])
  run.advance(60)
  assert.equal(run.health, 0)
  assert.equal(run.phase, 'over')
  assert.equal(run.lock, null)
  assert.equal(run.events.filter(e => e.type === 'over').length, 1)
  const { score, hits, misses, elapsed } = run
  type(run, 'Keyboard')
  run.advance(50)
  assert.deepEqual({ score: run.score, hits: run.hits, misses: run.misses, elapsed: run.elapsed }, { score, hits, misses, elapsed })
})

test('all local players see the same opening and the clock ends a surviving turn at 60 seconds', () => {
  const first = new Run('Normal', 42, true)
  const second = new Run('Normal', 42, true)
  assert.deepEqual(first.targets, second.targets)
  for (let i = 0; i < TURN_SECONDS * 10; i++) {
    sweep(first)
    first.advance(.1)
  }
  assert.equal(first.phase, 'over')
  assert.equal(first.timeLeft, 0)
  assert.equal(first.health, MAX_HEALTH)
  assert.ok(Math.abs(first.elapsed - TURN_SECONDS) < 1e-6)
  assert.equal(second.timeLeft, TURN_SECONDS)
})

test('seeded positions and time do not depend on frame rate', () => {
  const a = new Run('Normal', 91)
  const b = new Run('Normal', 91)
  const c = new Run('Normal', 92)
  assert.notDeepEqual(a.targets, c.targets)
  for (let i = 0; i < 150; i++) a.advance(1 / 30)
  for (let i = 0; i < 720; i++) b.advance(1 / 144)
  assert.deepEqual(a.targets, b.targets)
  assert.equal(a.elapsed, b.elapsed)
})

test('long runs retain unique targets, stable bounds and attainable wave progress', () => {
  for (const level of levels) {
    const game = new Run(level, 1337)
    for (let i = 0; i < 2400; i++) {
      game.advance(.2)
      assert.ok(game.phase !== 'over')
      const keys = game.targets.map(t => t.word[0])
      assert.equal(new Set(keys).size, keys.length)
      assert.ok(game.targets.length <= MAX_TARGETS + 1)
      assert.ok(game.waveProgress >= 0 && game.waveProgress <= 1)
      assert.ok(game.targets.every((t: Target) => Math.abs(t.x) <= 1 && Math.abs(t.y) <= 1))
      if (i % 2 === 0) {
        const enemy = game.targets.find(t => t.kind !== 'bomb')
        if (enemy) type(game, enemy.word)
      }
      game.events.length = 0
    }
    assert.ok(game.wave > 35)
    assert.equal(game.multiplier, 5)
    assert.equal(game.accuracy, 100)
  }
})

test('overlapping attackers cannot take several hearts on the same frame', () => {
  const run = new Run('Normal', 0)
  for (const target of run.targets) {
    target.x = .15
    target.y = 0
  }
  run.advance(.5)
  assert.equal(run.health, MAX_HEALTH - 1)
  run.advance(.2)
  assert.equal(run.health, MAX_HEALTH - 2)
})

test('number pickups have a clear position with a target in range', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const game = new Run('Normal', seed * 91247)
    game.advance(2)
    const bomb = game.targets.find(t => t.kind === 'bomb')!
    const closest = Math.min(...game.targets.filter(t => t !== bomb).map(t => distance(t, bomb)))
    assert.ok(closest >= .3 && closest <= BOMB_RADIUS, 'useful, visible pickup at seed ' + seed)
  }
})
