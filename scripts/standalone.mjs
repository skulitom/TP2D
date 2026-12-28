import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'

// Produce a second, double-clickable edition. Keep the Pages build split so it
// only downloads the artwork for the current screen shape and can cache assets.
const bundle = await build({
  logLevel: 'warn',
  build: {
    write: false,
    copyPublicDir: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: false,
  },
})
const files = bundle.output
const html = files.find(file => file.fileName === 'index.html')
const js = files.find(file => file.type === 'chunk' && file.isEntry)
const css = files.find(file => file.fileName.endsWith('.css'))
if (files.length !== 3 || !html || !js || !css) {
  throw new Error('The standalone build needs one script, one style sheet and one HTML entry.')
}

const licenses = await Promise.all(['Jersey-10', 'Press-Start-2P'].map(
  name => readFile('static/licenses/' + name + '.txt', 'utf8'),
))
const icon = await readFile('static/favicon.svg', 'base64')
const page = String(html.source)
  .replace(/<script [^>]*src="[^"]+"><\/script>/, () => '<script type="module">' + js.code + '</script>')
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + css.source + '</style>')
  .replace('./favicon.svg', 'data:image/svg+xml;base64,' + icon)
  .replace('</body>', () => '<script type="text/plain" id="font-licenses">' + licenses.join('\n') + '</script></body>')
if (page.includes('<script type="module" crossorigin src=') || !page.includes('<style>')) {
  throw new Error('Vite output changed. Check the inlined script and stylesheet.')
}
await mkdir('standalone', { recursive: true })
await writeFile('standalone/Typer-Space.html', page)
console.log('Wrote standalone/Typer-Space.html')
