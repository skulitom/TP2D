import { paintIcons } from '../art/icons.ts'
import { sprites } from '../art/enemies.ts'
import { levels, TURN_SECONDS, type Kind, type Level } from '../game/run.ts'
import { keyboardChoices, type Profile, type Result } from '../game/profile.ts'
import type { Challenge } from '../game/challenge.ts'
import { digits } from './hud.ts'

export type Panel =
  | { name: 'help' }
  | { name: 'settings'; activeLevel?: Level }
  | { name: 'challenge'; target: Challenge }
  | { name: 'share'; url: string }
  | { name: 'records'; level: Level }
  | { name: 'pause'; party: boolean }
  | { name: 'ready'; player: number; count: number; level: Level }
  | { name: 'over'; result: Result; best: boolean; level: Level; target?: number; shareable: boolean }
  | { name: 'turn'; result: Result; player: number; survived: boolean }
  | { name: 'ranking'; results: Result[] }

const button = (action: string, label: string, primary = false) =>
  `<button class="arcade ${primary ? 'primary' : 'secondary'}" data-action="${action}">${label}</button>`

function choice(name: string, values: readonly string[], selected: string) {
  return `<div class="choice" role="group" aria-label="${name}">${values.map(v =>
    `<button data-option="${name}" data-value="${v}" aria-pressed="${selected === v}">${v}</button>`).join('')}</div>`
}

function summary(data: Result) {
  return `<div class="final-score">${digits(data.score)}</div>
    <div class="stats">
      <div><strong>${digits(data.wave, 2)}</strong>Wave</div>
      <div><strong>${data.wpm}</strong>WPM</div>
      <div><strong>${data.accuracy}%</strong>Accuracy</div>
      <div><strong>${data.streak}</strong>Best streak</div>
    </div>`
}

function settings(profile: Profile, activeLevel?: Level) {
  const opts = profile.options
  const sliders = (['music', 'effects'] as const).map(key => `
    <label class="slider">${key === 'music' ? 'Music' : 'Effects'}
      <input type="range" min="0" max="100" step="5" value="${opts[key]}" data-slider="${key}">
      <output>${opts[key]}%</output>
    </label>`).join('')
  return `
    <div class="options">
      <div>Difficulty ${activeLevel ? `<strong class="current-level">${activeLevel}</strong>` : choice('level', levels, opts.level)}</div>
      <div>Sound
        <button class="switch" role="switch" data-action="mute" aria-label="Sound" aria-checked="${!opts.muted}"></button>
      </div>
      ${sliders}
      <div>On-screen keys ${choice('keyboard', keyboardChoices, opts.keyboard)}</div>
      <div>Reduce motion
        <button class="switch" role="switch" aria-label="Reduce motion" data-action="motion" aria-checked="${opts.reduced}"></button>
      </div>
    </div>
    ${button('back', 'DONE', true)}`
}

function help() {
  return `
    <div class="guide">
      <div><i data-sprite="hunter"></i><p><strong>Type to shoot.</strong> Match an alien’s letter or word before it hits your ship. No Enter needed.</p></div>
      <div><i data-sprite="boss"></i><p><strong>Finish your target.</strong> The first letter locks on. Backspace or three misses release it. Motherships spawn more aliens.</p></div>
      <div><i data-sprite="bomb"></i><p><strong>Blast a group.</strong> Type the gold number to destroy aliens inside its ring, even during a word.</p></div>
      <div><i data-ship></i><p><strong>Charge Nova.</strong> Complete words to fill the meter. Press Space or tap Nova to clear all but motherships.</p></div>
    </div>
    <p class="note">Every 4 kills raises your multiplier, up to ×5. A miss or hit resets it. Press Esc to pause.</p>
    ${button('back', 'GOT IT', true)}`
}

function highScores(profile: Profile, level: Level) {
  const rows = profile.records[level]
  return `
    ${choice('records', levels, level)}
    <table>
      <thead><tr><th>Rank</th><th>Score</th><th>Wave</th><th>Accuracy</th></tr></thead>
      <tbody>${rows.length ? rows.map((r, i) => `
        <tr><td>${digits(i + 1, 2)}</td><td>${digits(r.score)}</td><td>${digits(r.wave, 2)}</td><td>${r.accuracy}%</td></tr>`).join('') :
        '<tr><td colspan="4" class="empty-row">No scores yet.<br>Play solo to set a record!</td></tr>'}</tbody>
    </table>
    <p class="note">${profile.persistent ? 'Your top five solo runs on this device.' : 'Storage is unavailable. Scores last until you reload.'}</p>
    ${button('back', 'BACK')}`
}

function ranking(results: Result[]) {
  const ranks = results.map((r, i) => ({ ...r, player: i + 1 })).sort((a, b) => b.score - a.score)
  const title = ranks[0].score === ranks[1].score ? 'IT’S A TIE!' : 'P' + ranks[0].player + ' WINS!'
  return {
    title,
    body: `
      <table>
        <thead><tr><th>Player</th><th>Score</th><th>WPM</th><th>Accuracy</th></tr></thead>
        <tbody>${ranks.map(r => `<tr><td>P${r.player}</td><td>${digits(r.score)}</td><td>${r.wpm}</td><td>${r.accuracy}%</td></tr>`).join('')}</tbody>
      </table>
      ${button('start', 'PLAY AGAIN', true)}
      ${button('home', 'MAIN MENU')}`,
  }
}

function content(panel: Panel, profile: Profile) {
  switch (panel.name) {
    case 'help': return { title: 'HOW TO PLAY', body: help() }
    case 'settings': return { title: 'SETTINGS', body: settings(profile, panel.activeLevel) }
    case 'records': return { title: 'HIGH SCORES', body: highScores(profile, panel.level) }
    case 'pause': return {
      title: 'PAUSED',
      body: `${button('back', 'RESUME', true)}
        ${!panel.party ? button('start', 'RESTART') : ''}
        ${button('settings', 'SETTINGS')}
        ${button('help', 'HOW TO PLAY')}
        ${button('home', 'MAIN MENU')}`,
    }
    case 'challenge': return {
      title: 'CHALLENGE',
      body: `
        <p class="eyebrow">Score to beat · ${panel.target.level}</p>
        <div class="final-score">${digits(panel.target.score)}</div>
        <p>Face the same opening wave. Beat your friend’s score in one run.</p>
        ${button('start', 'ACCEPT', true)}
        ${button('home', 'MAIN MENU')}`,
    }
    case 'share': return {
      title: 'CHALLENGE',
      body: `
        <p>Send this link to a friend to challenge them to beat your score.</p>
        <input id="challenge-url" type="text" aria-label="Challenge link" readonly>
        ${button('copy', 'COPY LINK', true)}
        <p class="note" id="copy-status" role="status"></p>
        ${button('back', 'BACK')}`,
    }
    case 'over': return {
      title: panel.target && panel.result.score > panel.target ? 'YOU WIN!' : 'GAME OVER',
      body: `
        <p class="eyebrow">${panel.target ? 'Score to beat · ' + digits(panel.target) : panel.best ? 'NEW HIGH SCORE!' : panel.level + ' · Solo'}</p>
        ${summary(panel.result)}
        ${button('start', 'PLAY AGAIN', true)}
        ${panel.shareable ? button('share', 'CHALLENGE A FRIEND') : ''}
        ${button('home', 'MAIN MENU')}`,
    }
    case 'turn': return {
      title: `PLAYER ${panel.player}`,
      body: `<p class="eyebrow">${panel.survived ? 'TIME UP!' : 'SHIP LOST'}</p>
        ${summary(panel.result)}
        ${button('next-turn', 'NEXT PLAYER', true)}
        ${button('home', 'MAIN MENU')}`,
    }
    case 'ranking': return ranking(panel.results)
    case 'ready': return {
      title: `PLAYER ${panel.player}`,
      body: `<i class="ready-ship" data-ship></i>
        <p class="eyebrow">${panel.level} · Turn ${panel.player} of ${panel.count}</p>
        <p>Take turns on this device. Score as much as you can in ${TURN_SECONDS} seconds or until you lose all five hearts.</p>
        ${button('play', 'START TURN', true)}
        ${button('home', 'MAIN MENU')}`,
    }
  }
}

export function showPanel(dialog: HTMLDialogElement, panel: Panel, profile: Profile, fighter: HTMLCanvasElement) {
  const { title, body } = content(panel, profile)
  const closable = ['help', 'settings', 'records', 'pause', 'share'].includes(panel.name)
  dialog.dataset.panel = panel.name
  dialog.innerHTML = `<div class="panel">
    ${closable ? '<button class="square close" data-action="back" aria-label="Close"><i data-icon="close"></i></button>' : ''}
    <h2 id="dialog-title">${title}</h2>
    ${body}
  </div>`
  if (panel.name === 'share') dialog.querySelector<HTMLInputElement>('#challenge-url')!.value = panel.url
  paintIcons(dialog)
  for (const el of dialog.querySelectorAll<HTMLElement>('[data-sprite]')) {
    el.append(sprites[el.dataset.sprite as Kind][0])
  }
  for (const el of dialog.querySelectorAll('[data-ship]')) {
    const copy = document.createElement('canvas')
    copy.width = fighter.width
    copy.height = fighter.height
    copy.getContext('2d')!.drawImage(fighter, 0, 0)
    el.append(copy)
  }
  if (!dialog.open) dialog.showModal()
  const button = dialog.querySelector<HTMLElement>('.primary, .arcade')
  button?.focus({ preventScroll: true })
  dialog.scrollTop = 0
}
