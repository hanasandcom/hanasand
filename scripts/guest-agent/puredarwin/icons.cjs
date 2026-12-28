// Regenerate from the frontend's installed dependencies with node icons.cjs.
const {createRequire} = require('node:module')
const deps = createRequire(require.resolve('../../../frontend/package.json'))
const sharp = deps('sharp')
const icons = deps('lucide-react')
const {createElement} = deps('react')
const {renderToStaticMarkup} = deps('react-dom/server')
const palette = {
  spotlight: ['Search','3ac9ff','2554cc'],
  files: ['FolderOpen','66dafa','1665da'], web: ['Globe','a98afa','5230cd'],
  calculator: ['Calculator','ffbb54','ea580c'], settings: ['Settings','94a3b8','334155'],
  terminal: ['Terminal','374455','10121b','90ffcd'], texteditor: ['FilePenLine','4dd8cc','087e89'],
  activity: ['Activity','184854','081824','52ffc1'], logs: ['ListTree','575370','201c35','ffd187'],
  maps: ['MapPinned','80df98','078268'], imageviewer: ['Images','ff8890','b12586'],
  screenshot: ['ScanLine','71befa','4854cb'], disks: ['HardDrive','64748b','1e293b'],
  trash: ['Trash2','fafcff','bccadd','485870']
}
for (const [name,[icon,top,bottom,color='ffffff']] of Object.entries(palette)) {
  const glyph = renderToStaticMarkup(createElement(icons[icon], {
    color: '#'+color, size: 74, strokeWidth: 1.8
  }))
  const svg = `<svg width="256" height="256" viewBox="-8 -8 144 144" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="tile" x2=".25" y2="1"><stop stop-color="#${top}"/><stop offset="1" stop-color="#${bottom}"/></linearGradient>
      <linearGradient id="rim" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity=".08"/></linearGradient>
    </defs>
    <rect x="6" y="9" width="116" height="116" rx="29" fill="#000" opacity=".18"/>
    <rect x="6" y="5" width="116" height="116" rx="29" fill="url(#tile)" stroke="url(#rim)" stroke-width="2"/>
    <g transform="translate(27 26)">${glyph}</g>
  </svg>`
  sharp(Buffer.from(svg)).png().toFile(__dirname+'/icons/'+name+'.png')
}
