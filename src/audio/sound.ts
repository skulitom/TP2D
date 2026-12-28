import effectsUrl from '../assets/effects.mp3'
import musicUrl from '../assets/flight.mp3'
import type { Options } from '../game/profile.ts'

// Offset, duration and relative gain in the effects bank. Playback rate varies
// for larger impacts and gives correct letters a different feel from misses.
const cues = {
  laser: [0, .225, .34],
  pop: [1.99, .33, .74],
  up: [4.10, .91, .53],
  click: [5.99, .14, .49],
  blast: [6.98, .96, .67],
} as const
type Cue = keyof typeof cues

export class Sound {
  private options: Options
  private context?: AudioContext
  private bank?: Promise<AudioBuffer | null>
  private gain?: GainNode
  private track = new Audio()
  private playing = false

  constructor(options: Options) {
    this.options = options
    this.track.preload = 'none'
    this.track.src = musicUrl
    this.track.loop = true
    this.sync()
  }

  // Called only from direct input. A game remains playable if audio is blocked.
  unlock() {
    if (this.options.muted || !window.AudioContext) return
    try {
      if (!this.context) {
        const ctx = this.context = new AudioContext()
        this.gain = ctx.createGain()
        this.gain.connect(ctx.destination)
        this.bank = fetch(effectsUrl).then(r => r.arrayBuffer())
          .then(bytes => ctx.decodeAudioData(bytes)).catch(() => null)
        this.sync()
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    } catch {
      // Some browsers disable Web Audio when the output device is unavailable.
    }
  }

  sync() {
    const { muted, effects, music } = this.options
    if (this.gain) this.gain.gain.value = muted ? 0 : effects / 100
    this.track.volume = music / 100 * .75
    if (!this.playing || muted || !music) this.track.pause()
    else if (this.track.paused) void this.track.play().catch(() => {})
  }

  music(playing: boolean, restart = false) {
    this.playing = playing
    if (restart) this.track.currentTime = 0
    this.sync()
  }

  async play(cue: Cue, rate = 1) {
    if (this.options.muted || !this.options.effects || !this.context || !this.gain) return
    const ctx = this.context
    const then = performance.now()
    const buffer = await this.bank
    if (!buffer || this.options.muted || performance.now() - then > 300) return
    const [start, duration, level] = cues[cue]
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = rate
    const envelope = ctx.createGain()
    source.connect(envelope).connect(this.gain)
    const end = ctx.currentTime + duration / rate
    envelope.gain.setValueAtTime(level, ctx.currentTime)
    envelope.gain.setValueAtTime(level, end - .02)
    envelope.gain.linearRampToValueAtTime(0, end)
    source.start(ctx.currentTime, start, duration)
  }
}
