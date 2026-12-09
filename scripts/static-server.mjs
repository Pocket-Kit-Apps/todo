import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve('site')
const prefix = '/todo'
const port = 47341

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1')
  if (url.pathname === prefix) {
    response.writeHead(302, { location: '/todo/' })
    response.end()
    return
  }
  if (url.pathname !== prefix && !url.pathname.startsWith(`${prefix}/`)) {
    response.writeHead(404)
    response.end('not found')
    return
  }
  let rel = url.pathname.slice(prefix.length).replace(/^\/+/, '')
  if (rel === '' || rel.endsWith('/')) rel = `${rel}index.html`
  const file = path.resolve(root, rel)
  const rootResolved = path.resolve(root)
  if (file !== rootResolved && !file.startsWith(rootResolved + path.sep)) {
    response.writeHead(403)
    response.end()
    return
  }
  try {
    const body = await readFile(file)
    const type = types[path.extname(file)] ?? 'application/octet-stream'
    response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' })
    response.end(body)
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    response.end('not found')
  }
})

server.listen(port, '127.0.0.1', () => {
  console.log(`serving site at http://127.0.0.1:${port}/todo/`)
})
