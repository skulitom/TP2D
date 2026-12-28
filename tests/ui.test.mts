import test from 'node:test'
import assert from 'node:assert/strict'
import { challengeUrl, parseChallenge } from '../src/game/challenge.ts'
import { placeLabel, type Rect } from '../src/game/layout.ts'
import { Profile, stats } from '../src/game/profile.ts'
import { Run } from '../src/game/run.ts'

test('challenge links preserve the project path and exclude query strings', () => {
  const target = { level: 'Hard', seed: 4294967295, score: 12300 } as const
  const result = challengeUrl(new URL('https://test.github.io/TP2D/?extra=abc#old'), target)
  assert.equal(result, 'https://test.github.io/TP2D/#challenge=1-hard-4294967295-12300')
  assert.deepEqual(parseChallenge(new URL(result!).hash), target)
  assert.equal(challengeUrl(new URL('file:///a/index.html'), target), null)
})

test('malformed, unsupported or unbounded challenges are ignored', () => {
  for (const data of ['1-normal-0-0', '1-X-3-100', '1-hard-0-51', '2-easy-0-10', '1-easy-4294967296-50',
    '1-normal-42-1000<script>', '1-hard-0-1000000000000', '']) {
    assert.equal(parseChallenge('#challenge=' + data), null)
  }
})

test('labels respect screen boundaries and avoid occupied space', () => {
  const occupied = [{ x: 80, y: 80, w: 120, h: 32 }]
  for (const x of [0, 10, 95, 150, 220, 270]) {
    for (const y of [0, 10, 55, 90, 128, 169, 185]) {
      const body: Rect = { x, y, w: 40, h: 20 }
      const { rect } = placeLabel(body, 147, 24, 320, 210, [body], occupied)
      assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= 320 && rect.y + rect.h <= 210)
      assert.ok(rect.y + rect.h <= 80 || rect.y >= 112)
    }
  }
})

function storage(initial = '{}') {
  let value = initial
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem() { return value },
      setItem(_key: string, json: string) { value = json },
    },
  })
}

test('only the top five runs per difficulty persist, even after a reload', () => {
  storage()
  const profile = new Profile(false)
  profile.options.muted = true
  const result = stats(new Run())
  assert.equal(profile.add(result), false)
  for (const score of [400, 200, 100, 300, 500, 700, 600]) profile.add({ ...result, score })
  assert.equal(profile.add({ ...result, score: 700 }), false)
  profile.add({ ...result, score: 1000 }, 'Hard')
  const second = new Profile(false)
  assert.equal(second.options.muted, true)
  assert.equal(second.best, 700)
  assert.equal(second.records.Hard[0].score, 1000)
  assert.deepEqual(second.records.Normal.map(r => r.score), [700, 700, 600, 500, 400])
  assert.deepEqual(second.records.Easy, [])
})

test('corrupt and unavailable storage leave a usable in-memory profile', () => {
  storage('not json')
  assert.equal(new Profile(true).options.reduced, true)
  storage('{"options":{"level":"Other","effects":200,"music":-2},"records":{"Hard":[null,{"score":-3}]}}')
  const profile = new Profile(false)
  assert.deepEqual(profile.records.Hard, [])
  assert.equal(profile.options.level, 'Normal')
  assert.equal(profile.options.music, 35)
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error() } })
  const offline = new Profile(false)
  assert.equal(offline.persistent, false)
  offline.add({ ...stats(new Run()), score: 300 })
  assert.equal(offline.best, 300)
})
