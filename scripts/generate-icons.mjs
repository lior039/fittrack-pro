import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = resolve(root, 'public/icons')

const ART = `
  <g fill="url(#metal)">
    <rect x="168" y="236" width="176" height="40" rx="20" />
    <rect x="124" y="168" width="46" height="176" rx="18" />
    <rect x="342" y="168" width="46" height="176" rx="18" />
    <rect x="82" y="205" width="38" height="102" rx="15" />
    <rect x="392" y="205" width="38" height="102" rx="15" />
  </g>
  <g fill="#0a0d08" opacity="0.4">
    <rect x="86" y="212" width="8" height="88" rx="4" />
    <rect x="128" y="176" width="8" height="160" rx="4" />
    <rect x="376" y="176" width="8" height="160" rx="4" />
    <rect x="418" y="212" width="8" height="88" rx="4" />
  </g>
`

function iconSvg({ rounded, inset = 0 }) {
  const radius = rounded ? 112 : 0
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#151b12"/>
        <stop offset=".5" stop-color="#0a0c09"/>
        <stop offset="1" stop-color="#050605"/>
      </linearGradient>
      <radialGradient id="glow" cx=".22" cy=".04" r=".9">
        <stop offset="0" stop-color="#b7ff3c" stop-opacity=".34"/>
        <stop offset=".62" stop-color="#b7ff3c" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="metal" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#e2ff9d"/>
        <stop offset=".42" stop-color="#b7ff3c"/>
        <stop offset="1" stop-color="#77c70a"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" rx="${radius}" fill="url(#bg)"/>
    <rect width="512" height="512" rx="${radius}" fill="url(#glow)"/>
    <rect x="18" y="18" width="476" height="476" rx="${Math.max(radius - 18, 0)}" fill="none" stroke="#ffffff" stroke-opacity=".06" stroke-width="2"/>
    ${
      inset
        ? `<g transform="translate(256 256) scale(${inset}) translate(-256 -256)">${ART}</g>`
        : ART
    }
  </svg>`
}

await mkdir(outDir, { recursive: true })

const targets = [
  { file: 'icon-192.png', size: 192, rounded: true },
  { file: 'icon-512.png', size: 512, rounded: true },
  { file: 'icon-maskable-512.png', size: 512, rounded: false, inset: 0.78 },
  { file: 'apple-touch-icon.png', size: 180, rounded: false, inset: 0.88 },
  { file: 'favicon-32.png', size: 32, rounded: true },
]

for (const target of targets) {
  const svg = Buffer.from(iconSvg({ rounded: target.rounded, inset: target.inset ?? 0 }))
  await sharp(svg)
    .resize(target.size, target.size)
    .png({ compressionLevel: 9 })
    .toFile(resolve(outDir, target.file))
}

await writeFile(resolve(outDir, 'favicon.svg'), iconSvg({ rounded: true }))
console.log(`Generated ${targets.length} PNG icons + favicon.svg in public/icons`)
