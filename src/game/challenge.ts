import { levels, type Level } from './run.ts'

export interface Challenge {
  level: Level
  seed: number
  score: number
}

// Keep the link portable between a Pages project path and its custom domain.
// Only a version, difficulty, random seed and target score travel in the hash.
export function challengeUrl(location: URL, challenge: Challenge) {
  if (!['http:', 'https:'].includes(location.protocol)) return null
  const { level, seed, score } = challenge
  const url = new URL(location.href)
  url.search = ''
  url.hash = `challenge=1-${level.toLowerCase()}-${seed}-${score}`
  return url.href
}

export function parseChallenge(hash: string): Challenge | null {
  const match = /^#challenge=1-(easy|normal|hard)-(\d{1,10})-([1-9]\d{0,10})$/.exec(hash)
  if (!match) return null
  const level = levels.find(v => v.toLowerCase() === match[1])
  const seed = Number(match[2])
  const score = Number(match[3])
  if (!level || seed > 0xffffffff || score % 50) return null
  return { level, seed, score }
}
