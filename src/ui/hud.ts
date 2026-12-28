import { MAX_HEALTH, NOVA_CHARGE, type Run } from '../game/run.ts'
import { paintIcon } from '../art/icons.ts'

export const get = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
export const digits = (n: number, width = 6) => String(n).padStart(width, '0')

function setText(el: HTMLElement, text: string) {
  if (el.textContent !== text) el.textContent = text
}

export function buildKeyboard(onKey: (key: string) => void) {
  const keyboard = get('#keyboard')
  for (const letters of ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']) {
    const row = document.createElement('div')
    keyboard.append(row)
    const keys = letters.split('')
    if (letters[0] === 'Z') keys.push('Backspace')
    for (const key of keys) {
      const button = document.createElement('button')
      button.dataset.key = key
      button.tabIndex = -1
      button.setAttribute('aria-label', key === 'Backspace' ? 'Release target' : key)
      button.textContent = key === 'Backspace' ? 'DEL' : key
      row.append(button)
    }
  }
  // Fire on press for low latency, including two-thumb play. Keyboard and
  // assistive-technology clicks without a pointer are handled separately.
  keyboard.addEventListener('pointerdown', e => {
    if (!(e.target instanceof HTMLButtonElement) || e.button !== 0) return
    e.preventDefault()
    onKey(e.target.dataset.key!)
  })
  keyboard.addEventListener('click', e => {
    if (e.detail === 0 && e.target instanceof HTMLButtonElement) onKey(e.target.dataset.key!)
  })
}

export class Hud {
  private score = get('#score')
  private wave = get('#wave')
  private progress = get('#progress')
  private hearts = get('#hearts')
  private charge = get('#charge')
  private nova = get<HTMLButtonElement>('#nova')
  private accuracy = get('#accuracy')
  private combo = get('#combo')
  private wpm = get('#wpm')
  private message = get('#hint')
  private pilot = get('#pilot')
  private banner = get('#banner')
  private bannerTitle = get('#banner strong')
  private bannerSubtitle = get('#banner span')
  private noticeUntil = 0
  private hint = ''
  private player = 1
  private challenge = 0
  private highlighted?: HTMLElement

  constructor() {
    for (let i = 0; i < MAX_HEALTH; i++) {
      const heart = document.createElement('i')
      paintIcon(heart, 'heart')
      this.hearts.append(heart)
    }
  }

  begin(run: Run, player: number, challenge = 0) {
    this.challenge = challenge
    this.player = player
    this.pilot.hidden = !run.timed && !challenge
    this.noticeUntil = 0
    this.hint = ''
    this.update(run)
  }

  update(run: Run) {
    setText(this.score, digits(run.score))
    setText(this.combo, '×' + run.multiplier)
    this.combo.hidden = run.multiplier === 1
    setText(this.wave, 'WAVE ' + digits(run.wave, 2))
    if (run.timed) setText(this.pilot, 'P' + this.player + ' · ' + run.timeLeft + 's')
    if (this.challenge) setText(this.pilot, run.score > this.challenge ? 'BEATEN!' : 'GOAL ' + digits(this.challenge))
    this.progress.style.width = (run.waveProgress * 100) + '%'
    for (let i = 0; i < MAX_HEALTH; i++) this.hearts.children[i].classList.toggle('empty', i >= run.health)
    this.hearts.setAttribute('aria-label', run.health + ' of ' + MAX_HEALTH + ' hearts')
    this.charge.style.width = (run.charge / NOVA_CHARGE * 100) + '%'
    this.nova.disabled = !run.canNova
    this.nova.setAttribute('aria-label', 'Nova blast ' + Math.round(100 * run.charge / NOVA_CHARGE) + '% charged')
    setText(this.accuracy, run.accuracy + '%')
    setText(this.wpm, String(run.wpm))

    const next = run.lock?.word[run.lock.typed]
    if (next !== this.highlighted?.dataset.key) {
      this.highlighted?.classList.remove('expected')
      this.highlighted = next ? get('#keyboard [data-key="' + next + '"]') : undefined
      this.highlighted?.classList.add('expected')
    }

    const notice = (text: string, duration: number) => {
      this.hint = text
      this.noticeUntil = run.elapsed + duration
    }
    for (const event of run.events) {
      if (event.type === 'boss') notice('Mothership! Finish its word to stop reinforcements.', 4)
      if (event.type === 'bomb' && run.wave <= 2) notice('Type the gold number to blast nearby aliens.', 4)
      if (event.type === 'power') notice('Nova ready! Clear the field.', 3)
      if (event.type === 'detonate' || event.type === 'nova') notice('', 0)
      if (event.type === 'miss' && run.lock) notice('Continue the word or release with ' + (get('#keyboard').hidden ? 'Backspace.' : 'DEL.'), 2)
    }
    let hint = ''
    if (this.noticeUntil > run.elapsed) hint = this.hint
    else if (!run.hits) hint = 'Type the letters on the aliens to fire.'
    else if (run.lock && run.hits <= 8) hint = 'Finish the word to destroy the alien.'
    else if (run.streak >= 4) hint = run.streak + ' HIT STREAK'
    setText(this.message, hint)
    this.message.classList.toggle('streak', hint.endsWith('STREAK'))
    this.banner.hidden = run.phase !== 'break'
    if (run.phase === 'break') {
      setText(this.bannerTitle, 'WAVE ' + digits(run.wave, 2) + ' CLEAR')
      setText(this.bannerSubtitle, (run.wave + 1) % 3 === 0 ? 'Mothership incoming!' : 'Get ready for wave ' + (run.wave + 1))
    }
  }
}
