import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const any = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="108" fill="#0f5e56"/>
  <rect x="96" y="124" width="320" height="36" rx="18" fill="#f4fffd"/>
  <rect x="96" y="180" width="200" height="36" rx="18" fill="#f4fffd" opacity="0.72"/>
  <path d="M150 300 l78 78 156-176" fill="none" stroke="#f4fffd" stroke-width="42" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`

const maskable = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0f5e56"/>
  <g transform="translate(77 77) scale(0.7)">
    <rect x="96" y="124" width="320" height="36" rx="18" fill="#f4fffd"/>
    <rect x="96" y="180" width="200" height="36" rx="18" fill="#f4fffd" opacity="0.72"/>
    <path d="M150 300 l78 78 156-176" fill="none" stroke="#f4fffd" stroke-width="42" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`

const out = path.resolve('public')
await mkdir(out, { recursive: true })

await sharp(Buffer.from(any)).resize(192, 192).png().toFile(path.join(out, 'pwa-192.png'))
await sharp(Buffer.from(any)).resize(512, 512).png().toFile(path.join(out, 'pwa-512.png'))
await sharp(Buffer.from(maskable)).resize(512, 512).png().toFile(path.join(out, 'pwa-maskable-512.png'))
await sharp(Buffer.from(any)).resize(180, 180).png().toFile(path.join(out, 'apple-touch-icon.png'))
