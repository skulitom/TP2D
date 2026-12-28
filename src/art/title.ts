// Original lettering on a 28-pixel cap grid. Each pair is a corner, with holes
// separated by slashes. Scan-converting after the shear keeps hard pixel steps.
const letters: Record<string, string> = {
  T: '0 0 32 0 32 7 21 7 21 28 11 28 11 7 0 7',
  Y: '0 0 10 0 16 10 22 0 32 0 21 18 21 28 11 28 11 18',
  P: '0 0 26 0 30 4 30 15 26 19 10 19 10 28 0 28 / 10 7 20 7 20 12 10 12',
  E: '0 0 29 0 29 7 10 7 10 11 26 11 26 17 10 17 10 21 29 21 29 28 0 28',
  R: '0 0 26 0 30 4 30 13 26 17 32 28 21 28 16 19 10 19 10 28 0 28 / 10 7 20 7 20 12 10 12',
  S: '4 0 31 0 31 7 10 7 10 11 27 11 31 15 31 24 27 28 0 28 0 21 21 21 21 17 4 17 0 13 0 4',
  A: '8 0 26 0 34 28 24 28 23 23 11 23 10 28 0 28 / 15 7 19 7 21 16 13 16',
  C: '4 0 30 0 30 7 10 7 10 21 30 21 30 28 4 28 0 24 0 4',
}

function wordMask(word: string) {
  const mask = document.createElement('canvas')
  mask.width = 188
  mask.height = 28
  const ctx = mask.getContext('2d', { willReadFrequently: true })!
  let x = 0
  for (const char of word) {
    let width = 0
    ctx.beginPath()
    for (const path of letters[char].split(' / ')) {
      const coords = path.split(' ').map(Number)
      for (let i = 0; i < coords.length; i += 2) {
        const [u, v] = [coords[i], coords[i + 1]]
        width = Math.max(width, u)
        const left = u + x + (28 - v) * 0.21
        if (i === 0) ctx.moveTo(left, v)
        else ctx.lineTo(left, v)
      }
      ctx.closePath()
    }
    ctx.fill('evenodd')
    x += width + 3
  }
  const shape = ctx.getImageData(0, 0, mask.width, mask.height)
  const data = shape.data
  for (let i = 3; i < data.length; i += 4) data[i] = data[i] > 126 ? 255 : 0
  ctx.putImageData(shape, 0, 0)
  return { mask, width: x + 3 }
}

const ice = ['#ffffff', '#f4ffff', '#cef9ff', '#a1edff', '#74dfff', '#41c7ff', '#228cff', '#1c98ff', '#2db9ff', '#41dbff', '#79faff', '#e0ffff']
const flare = ['#ffffc8', '#ffed89', '#ffce62', '#ffac50', '#ff804b', '#ff604e', '#ff3264', '#ff2373', '#ff2580', '#ff338b', '#ff5b9e', '#ffb6bd']

function paintWord(ctx: CanvasRenderingContext2D, word: string, y: number, colors: string[], sides: string[]) {
  const { mask, width } = wordMask(word)
  const x = Math.floor((ctx.canvas.width - width) / 2)
  const color = mask.getContext('2d')!
  color.globalCompositeOperation = 'source-atop'
  const fill = (ink: string) => {
    color.fillStyle = ink
    color.fillRect(0, 0, mask.width, mask.height)
  }

  // Extruded faces, stepped outline, then a one-pixel bevel.
  fill('#090629')
  for (let dy = -2; dy <= 8; dy++) {
    for (let dx = -2; dx <= 2; dx++) ctx.drawImage(mask, x + dx - Math.max(0, Math.floor(dy / 3)), y + dy)
  }
  for (let d = 6; d > 0; d--) {
    fill(sides[d - 1])
    ctx.drawImage(mask, x - Math.floor(d / 3), y + d)
  }
  const bands = [1, 4, 7, 10, 12, 14, 16, 19, 22, 25, 27, 28]
  bands.forEach((end, i) => {
    const start = bands[i - 1] || 0
    color.fillStyle = colors[i]
    color.fillRect(0, start, mask.width, end - start)
  })
  ctx.drawImage(mask, x, y)
  fill('#ffffff')
  color.globalCompositeOperation = 'destination-out'
  color.drawImage(mask, 1, 1)
  ctx.drawImage(mask, x, y)
}

export function drawTitle(canvas: HTMLCanvasElement) {
  canvas.width = 192
  canvas.height = 77
  const ctx = canvas.getContext('2d')!
  paintWord(ctx, 'TYPER', 3, ice, ['#2356e1', '#1633c4', '#2722b7', '#281c94', '#271672', '#190e54'])
  paintWord(ctx, 'SPACE', 34, flare, ['#d80860', '#ab0857', '#96115c', '#780e5c', '#620b55', '#440940'])
}
