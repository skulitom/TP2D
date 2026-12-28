// All game sprites are drawn at native resolution, then enlarged with nearest
// neighbour sampling. The fighter and aliens mirror around their center seam.
export type Sprite = HTMLCanvasElement

export const palette: Record<string, string> = {
  k: '#080723', n: '#15103e', i: '#2c2064', d: '#44327f', v: '#744acf', l: '#b285ff',
  w: '#ffffff', a: '#e7faff', s: '#a5c3fc', b: '#5170ca', u: '#283ca0', p: '#7160f1',
  t: '#80ffff', c: '#19deff', o: '#1385f3', h: '#2651cc', y: '#ffeb62', e: '#ffab26',
  f: '#ff652a', r: '#fd355f', m: '#b51c55', q: '#6a104d', j: '#ffe7a3', z: '#ff85d3',
  g: '#85ff9f', x: '#22d698', G: '#089397', P: '#fc43b0', V: '#a432c3', D: '#552281',
}

export function pixels(rows: string[], mirror = false, colors = palette): Sprite {
  const sprite = document.createElement('canvas')
  const width = Math.max(...rows.map(row => row.length))
  sprite.width = mirror ? width * 2 : width
  sprite.height = rows.length
  const ctx = sprite.getContext('2d')!
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ink = colors[row[x]]
      if (!ink) continue
      ctx.fillStyle = ink
      ctx.fillRect(x, y, 1, 1)
      if (mirror) ctx.fillRect(sprite.width - x - 1, y, 1, 1)
    }
  })
  return sprite
}

export const fighter = pixels([
  '...................k',
  '..................kw',
  '..................kw',
  '..................kw',
  '.................kaw',
  '.................kaw',
  '.................ksw',
  '................ksaw',
  '................ksaw',
  '...........k...kbwaw',
  '..........kwk..kwbsw',
  '..........kwk..kwsbb',
  '..........ksk.kwsukk',
  '..........ksk.kabktw',
  '.........krfk.kwkctw',
  '.........krfkkaskctt',
  '....k....kmrkwawkocc',
  '...kwk...kskwawwkoco',
  '...kwk..kkwawawwkhho',
  '...kak.kwawawsaskuhh',
  '...kskkwawkwsbbwbkuu',
  '...kbkwawkkaauuswakk',
  '...krwawknkbwkkbwwsw',
  '..krwawkwssbwkkswwaw',
  '.krrawkwasskakkswwaw',
  'kfrsskwassbkakkrwsaw',
  'krsskwasbbukbkmrrsaw',
  'kmskwasbuuknkmmmkbaw',
  'kqkwsbbukknkbskkksbs',
  'kkwbbukkk.ksssskkbks',
  'kbbukk....kbbubk.kkk',
  'kukk......kkkkkk.kbb',
  'kk.........kcck..kkk',
  '...........kttk...kc',
], true)

export const thrusters = [pixels([
  '...........wttw...tt',
  '...........wttw...ww',
  '...........cttc..cww',
  '............tt...cwt',
  '............cc....tt',
  '............oc....tt',
  '............o.....cc',
  '..................oc',
  '...................c',
  '...................o',
], true), pixels([
  '...........twwt...tt',
  '...........twwt..cww',
  '...........cttc..ctw',
  '............tt...oct',
  '............cc....ct',
  '..................oc',
  '............o......c',
  '...................o',
], true)]
