import './style.css'
import './ui/hud.css'
import './ui/panels.css'
import { paintIcon, paintIcons } from './art/icons.ts'
import { drawTitle } from './art/title.ts'
import { drawFighter, Sky } from './art/sky.ts'
import { Sound } from './audio/sound.ts'
import { challengeUrl, parseChallenge } from './game/challenge.ts'
import { Arena } from './game/arena.ts'
import { Profile, stats, type Options, type Result } from './game/profile.ts'
import { Run, type Level } from './game/run.ts'
import { buildKeyboard, digits, get, Hud } from './ui/hud.ts'
import { showPanel, type Panel } from './ui/panels.ts'

const profile = new Profile(matchMedia('(prefers-reduced-motion: reduce)').matches)
const options = profile.options
const sound = new Sound(options)
const home = get('#home')
const game = get('#game')
const dialog = get<HTMLDialogElement>('#overlay')
const keyboard = get('#keyboard')
const sky = new Sky(get('#sky'))
const fighter = get<HTMLCanvasElement>('#fighter')
const arena = new Arena(get('#field'))
const hud = new Hud()
const touch = matchMedia('(pointer: coarse)')
const panels: Panel[] = []
let challenge = parseChallenge(location.hash)
let players = 1
let turn = 1
let seed = 0
let results: Result[] = []
let run: Run | null = null
let last = performance.now()
let lastSky = -Infinity
let lastHud = -Infinity
let endDelay = 0

function updateSoundIcons() {
  const label = options.muted ? 'Unmute sound' : 'Mute sound'
  for (const el of document.querySelectorAll<HTMLButtonElement>('.square[data-action=mute]')) {
    el.title = label
    el.setAttribute('aria-label', label)
    paintIcon(el.querySelector('i')!, options.muted ? 'muted' : 'sound')
  }
  dialog.querySelector('.switch[data-action=mute]')?.setAttribute('aria-checked', String(!options.muted))
}

function updateSettings() {
  profile.save()
  sound.sync()
  document.documentElement.classList.toggle('reduced', options.reduced)
  keyboard.hidden = options.keyboard === 'Hide' || (options.keyboard === 'Auto' && !touch.matches)
  updateSoundIcons()
  get('#best').textContent = digits(profile.best)
  const level = get('#difficulty')
  level.hidden = options.level === 'Normal'
  level.textContent = options.level
}

function selectPlayers(by: number) {
  players = (players - 1 + by + 4) % 4 + 1
  get('#players').textContent = players === 1 ? '1 PLAYER' : players + ' PLAYERS'
  get('#party-note').hidden = players === 1
}

function redrawPanel() {
  const panel = panels.at(-1)
  if (panel) showPanel(dialog, panel, profile, fighter)
  else if (dialog.open) dialog.close()
}

function open(panel: Panel) {
  panels.push(panel)
  redrawPanel()
}

function dismissAll() {
  panels.length = 0
  redrawPanel()
}

function menu() {
  if (challenge) {
    challenge = null
    history.replaceState(null, '', location.pathname + location.search)
  }
  sound.music(false)
  run = null
  arena.reset()
  game.hidden = true
  home.hidden = false
  dismissAll()
  lastSky = -Infinity
  get('#best').textContent = digits(profile.best)
  get('#start').focus({ preventScroll: true })
}

function back() {
  const panel = panels.pop()
  if (!panel) return
  if (['over', 'turn', 'ranking', 'ready', 'challenge'].includes(panel.name)) return menu()
  redrawPanel()
  if (!panels.length && run) {
    last = performance.now()
    sound.music(true)
    game.focus({ preventScroll: true })
  }
}

function play() {
  dismissAll()
  home.hidden = true
  game.hidden = false
  run = new Run(challenge?.level ?? options.level, seed, players > 1)
  arena.reset()
  endDelay = 0
  hud.begin(run, turn, challenge?.score)
  arena.draw(run, 0, options.reduced)
  get('#space').style.filter = 'none'
  sound.music(true, true)
  void sound.play('up', 1.3)
  game.focus({ preventScroll: true })
  last = performance.now()
}

function ready() {
  dismissAll()
  open({ name: 'ready', player: turn, count: players, level: options.level })
}

function start() {
  seed = challenge?.seed ?? Math.floor(Math.random() * 4294967296)
  turn = 1
  results = []
  if (players === 1) play()
  else ready()
}

function finish(active: Run) {
  const result = stats(active)
  run = null
  sound.music(false)
  if (players === 1) {
    open({
      name: 'over', result, best: profile.add(result, active.level), level: active.level,
      target: challenge?.score, shareable: result.score > 0 && /^https?:$/.test(location.protocol),
    })
  } else {
    results.push(result)
    if (turn === players) open({ name: 'ranking', results })
    else open({ name: 'turn', result, player: turn, survived: active.health > 0 })
  }
}

function pause() {
  if (!run || run.phase === 'over' || dialog.open) return
  sound.music(false)
  open({ name: 'pause', party: players > 1 })
}

function input(key: string) {
  if (!run || dialog.open) return
  run.fire(key)
  lastHud = -Infinity
}

function toggleSound() {
  options.muted = !options.muted
  if (!options.muted && !options.effects && !options.music) {
    options.music = 35
    options.effects = 65
  }
  sound.unlock()
  updateSettings()
  void sound.play('click')
}

const fullscreen = get<HTMLButtonElement>('[data-action=fullscreen]')
fullscreen.hidden = !document.fullscreenEnabled
document.addEventListener('fullscreenchange', () => {
  const name = document.fullscreenElement ? 'Exit full screen' : 'Full screen'
  fullscreen.setAttribute('aria-label', name)
  fullscreen.title = name
  paintIcon(fullscreen.querySelector('i')!, document.fullscreenElement ? 'shrink' : 'fullscreen')
  if (!document.fullscreenElement) pause()
})

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    fullscreen.hidden = true
  }
}

function share() {
  const panel = panels.at(-1)
  if (panel?.name !== 'over') return
  const url = challengeUrl(new URL(location.href), { level: panel.level, seed, score: panel.result.score })
  if (url) open({ name: 'share', url })
}

async function copy() {
  const input = get<HTMLInputElement>('#challenge-url')
  const status = get('#copy-status')
  try {
    await navigator.clipboard.writeText(input.value)
    status.textContent = 'Link copied!'
  } catch {
    input.select()
    status.textContent = 'Select and copy the link above.'
  }
}

const actions: Record<string, () => void> = {
  start, play, home: menu, back, pause, share, copy,
  'next-turn': () => { turn++; ready() },
  next: () => selectPlayers(1),
  previous: () => selectPlayers(-1),
  nova: () => input(' '),
  records: () => open({ name: 'records', level: options.level }),
  help: () => open({ name: 'help' }),
  settings: () => open({ name: 'settings', activeLevel: run?.level }),
  fullscreen: () => void toggleFullscreen(),
  mute: toggleSound,
  motion: () => {
    options.reduced = !options.reduced
    get('[data-action=motion]').setAttribute('aria-checked', String(options.reduced))
    updateSettings()
    lastSky = -Infinity
  },
}

function selectOption(button: HTMLButtonElement) {
  const { option, value } = button.dataset
  if (option === 'records') {
    panels[panels.length - 1] = { name: 'records', level: value as Level }
    redrawPanel()
    get('[data-option=records][aria-pressed=true]').focus({ preventScroll: true })
    return
  }
  if (option === 'level' && !run) options.level = value as Level
  if (option === 'keyboard') options.keyboard = value as Options['keyboard']
  for (const tab of button.parentElement!.querySelectorAll('button')) {
    tab.setAttribute('aria-pressed', String(tab === button))
  }
  updateSettings()
}

document.addEventListener('pointerdown', () => sound.unlock(), { capture: true })
document.addEventListener('click', e => {
  if (!(e.target instanceof Element)) return
  const button = e.target.closest('button')
  if (!button || button.disabled || button.dataset.key) return
  const action = button.dataset.action ?? button.id
  if (!['mute', 'start', 'play', 'nova'].includes(action)) void sound.play('click')
  if (button.dataset.option) selectOption(button)
  else actions[action]?.()
  if (run && !dialog.open) game.focus({ preventScroll: true })
})

dialog.addEventListener('input', e => {
  const slider = e.target
  if (!(slider instanceof HTMLInputElement)) return
  const key = slider.dataset.slider as 'music' | 'effects'
  options[key] = slider.valueAsNumber
  slider.nextElementSibling!.textContent = slider.value + '%'
  if (slider.valueAsNumber > 0) options.muted = false
  sound.unlock()
  updateSettings()
})
dialog.addEventListener('change', e => {
  if (e.target instanceof HTMLInputElement && e.target.dataset.slider === 'effects') void sound.play('pop')
})
dialog.addEventListener('cancel', e => {
  e.preventDefault()
  back()
})

document.addEventListener('keydown', e => {
  if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return
  sound.unlock()
  if (dialog.open) {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (!e.repeat) back()
    }
    return
  }
  if (run) {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (!e.repeat) pause()
    } else if (e.key === 'Backspace' || /^[a-zA-Z0-9 ]$/.test(e.key)) {
      e.preventDefault()
      if (!e.repeat) input(e.key)
    }
    return
  }
  if (e.repeat) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    selectPlayers(e.key === 'ArrowRight' ? 1 : -1)
    void sound.play('click')
  } else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault()
    start()
  }
})

// An incoming link may only change the fragment if the menu is already open.
window.addEventListener('hashchange', () => {
  if (run || !game.hidden) return
  const target = parseChallenge(location.hash)
  if (target) {
    dismissAll()
    challenge = target
    selectPlayers(1 - players)
    open({ name: 'challenge', target })
  } else if (challenge) {
    challenge = null
    menu()
  }
})
window.addEventListener('blur', pause)
document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
touch.addEventListener('change', updateSettings)
buildKeyboard(input)
drawTitle(get('#title'))
paintIcons()
updateSettings()
if (challenge) {
  drawFighter(fighter)
  sky.draw(2)
  open({ name: 'challenge', target: challenge })
}

function feedback(active: Run) {
  let impacts = 0
  for (const event of active.events) {
    switch (event.type) {
      case 'shot': void sound.play('laser', 1 + event.target.typed * .05); break
      case 'kill':
        if (++impacts === 1) void sound.play(event.target.kind === 'boss' ? 'blast' : 'pop')
        break
      case 'nova':
      case 'detonate':
      case 'damage': void sound.play('blast', event.type === 'damage' ? .75 : 1); break
      case 'clear':
      case 'power': void sound.play('up', event.type === 'power' ? 1.4 : 1); break
      case 'miss': void sound.play('click', .45); break
      case 'wave':
        get('#space').style.filter = 'hue-rotate(' + ((Math.floor((active.wave - 1) / 3) % 4) * 67) + 'deg)'
        break
    }
  }
}

function frame(now: number) {
  const dt = Math.min(Math.max(0, (now - last) / 1000), .25)
  last = now
  if (!dialog.open) {
    if (run) {
      if (run.phase !== 'over') run.advance(dt)
      arena.draw(run, dt, options.reduced)
      if (run.events.length || now - lastHud > 125) {
        hud.update(run)
        lastHud = now
      }
      feedback(run)
      run.events.length = 0
      if (run.phase === 'over') {
        if (endDelay === 0) sound.music(false)
        endDelay += dt
        if (options.reduced || run.health > 0 || endDelay >= .6) finish(run)
      }
    } else if (lastSky === -Infinity || (!options.reduced && now - lastSky > 66)) {
      sky.draw(options.reduced ? 2 : now / 1000)
      drawFighter(fighter, Math.floor(now / 100))
      lastSky = now
    }
  }
  requestAnimationFrame(frame)
}
window.addEventListener('resize', () => { lastSky = -Infinity })
requestAnimationFrame(frame)
