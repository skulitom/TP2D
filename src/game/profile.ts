import { levels, type Level, type Run } from './run.ts'

export const keyboardChoices = ['Auto', 'Show', 'Hide'] as const
export interface Options {
  level: Level
  music: number
  effects: number
  muted: boolean
  reduced: boolean
  keyboard: typeof keyboardChoices[number]
}

export interface Result {
  score: number
  wave: number
  accuracy: number
  wpm: number
  streak: number
  enemies: number
}

export function stats(run: Run): Result {
  const { score, wave, accuracy, wpm, bestStreak: streak, enemies } = run
  return { score, wave, accuracy, wpm, streak, enemies }
}

const key = 'typer-space.v2'
const volume = (v: unknown, fallback: number) => typeof v === 'number' && v >= 0 && v <= 100 ? v : fallback

function isResult(value: unknown): value is Result {
  const fields = ['score', 'wave', 'wpm', 'accuracy', 'streak', 'enemies']
  return !!value && typeof value === 'object' && fields.every(field => {
    const n = (value as Record<string, unknown>)[field]
    return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
  })
}

export class Profile {
  options: Options
  records: Record<Level, Result[]> = { Easy: [], Normal: [], Hard: [] }
  persistent = true

  constructor(reduceMotion: boolean) {
    let saved
    try {
      saved = JSON.parse(localStorage.getItem(key) ?? '{}')
    } catch {
      // Private windows and some embedded players disallow storage.
    }
    const data = saved?.options
    this.options = {
      level: levels.includes(data?.level) ? data.level : 'Normal',
      music: volume(data?.music, 35),
      effects: volume(data?.effects, 65),
      muted: data?.muted === true,
      reduced: typeof data?.reduced === 'boolean' ? data.reduced : reduceMotion,
      keyboard: keyboardChoices.includes(data?.keyboard) ? data.keyboard : 'Auto',
    }
    for (const level of levels) {
      const table = saved?.records?.[level]
      if (Array.isArray(table)) this.records[level] = table.filter(isResult).slice(0, 5)
    }
    this.save()
  }

  get best() {
    return this.records[this.options.level][0]?.score ?? 0
  }

  add(result: Result, level: Level = this.options.level) {
    if (result.score === 0) return false
    const table = this.records[level]
    const isBest = result.score > (table[0]?.score ?? 0)
    table.push(result)
    table.sort((a, b) => b.score - a.score)
    if (table.length > 5) table.pop()
    this.save()
    return isBest
  }

  save() {
    try {
      localStorage.setItem(key, JSON.stringify({ options: this.options, records: this.records }))
      this.persistent = true
    } catch {
      this.persistent = false
    }
  }
}
