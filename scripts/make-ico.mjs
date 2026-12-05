import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = resolve(root, 'public/icons/icon-512.png')
const target = resolve(root, 'public/icons/fittrack.ico')
const sizes = [16, 24, 32, 48, 64, 128, 256]

const input = await readFile(source)
const images = await Promise.all(
  sizes.map((size) => sharp(input).resize(size, size).png({ compressionLevel: 9 }).toBuffer()),
)

const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0) // reserved
header.writeUInt16LE(1, 2) // type: icon
header.writeUInt16LE(images.length, 4)

let offset = 6 + images.length * 16
const entries = images.map((image, index) => {
  const size = sizes[index]
  const entry = Buffer.alloc(16)
  entry.writeUInt8(size === 256 ? 0 : size, 0)
  entry.writeUInt8(size === 256 ? 0 : size, 1)
  entry.writeUInt8(0, 2) // palette
  entry.writeUInt8(0, 3) // reserved
  entry.writeUInt16LE(1, 4) // color planes
  entry.writeUInt16LE(32, 6) // bits per pixel
  entry.writeUInt32LE(image.length, 8)
  entry.writeUInt32LE(offset, 12)
  offset += image.length
  return entry
})

await writeFile(target, Buffer.concat([header, ...entries, ...images]))
console.log(`Wrote ${target} with ${sizes.join(', ')} px images`)
