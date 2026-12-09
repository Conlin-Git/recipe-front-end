import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const feature = dirname(fileURLToPath(import.meta.url))
const assets = resolve(feature, '../../../public/misaka')
const page = join(assets, 'index.html')
const inputs = ['frame.html', 'motion.js', 'portrait.css', 'view-layout.css', 'rig.json'].map(name => join(feature, name))
const read = path => readFileSync(path, 'utf8')

function buildPage() {
  const [template, motion, css, layout, rig] = inputs.map(read)
  const { parts, legs, idleLegs } = JSON.parse(rig)
  const packed = {}
  const files = [...inputs]
  for (const [name, position] of Object.entries(parts)) {
    const file = join(assets, 'layers', name + '.webp')
    files.push(file)
    const [x, y, width, height] = position
    packed[name] = [x, y, 'data:image/webp;base64,' + readFileSync(file).toString('base64'), width, height]
  }

  const pageHtml = template
    .replace('<!-- portrait styles -->', () => '<style>\n' + layout + '\n' + css + '</style>')
    .replace('<!-- portrait artwork -->', () => '<script type="application/json" id="artwork">' + JSON.stringify({ parts: packed, legs, idleLegs }) + '</script>')
    .replace('<!-- portrait motion -->', () => '<script>\n' + motion + '</script>')
  if (!existsSync(page) || read(page) !== pageHtml) writeFileSync(page, pageHtml)
  return files
}

// Vite copies public into dist; refresh the offline page before that copy and on source edits.
export function misakaPortrait() {
  let watched = new Set()
  function rebuild() {
    watched = new Set(buildPage())
  }
  return {
    name: 'misaka-portrait',
    buildStart() {
      rebuild()
      for (const file of watched) this.addWatchFile(file)
    },
    configureServer(server) {
      const update = file => {
        if (watched.has(file)) rebuild()
      }
      server.watcher.on('change', update)
      server.httpServer?.once('close', () => server.watcher.off('change', update))
    },
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) buildPage()
