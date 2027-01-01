import { spawnSync } from 'node:child_process'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const PORT = 4180
const root = fileURLToPath(new URL('../../', import.meta.url))
const out = join(root, 'node_modules/.chepi-browser-tests')

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
}

/** Builds the real app and the preview and serves them like GitHub Pages does. */
export default async function setup() {
  for (const [base, folder] of [
    ['/chepi/', 'chepi'],
    ['/chepi/preview/', 'chepi/preview'],
  ]) {
    const result = spawnSync('npx', ['vite', 'build', '--outDir', join(out, folder), '--emptyOutDir'], {
      cwd: root,
      env: { ...process.env, BASE_PATH: base, NODE_ENV: 'production' },
      encoding: 'utf8',
    })
    if (result.status !== 0) throw new Error(result.stdout + result.stderr)
  }

  const server = createServer((request, response) => {
    let file = join(out, decodeURIComponent(new URL(request.url, 'http://x').pathname))
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    if (!existsSync(file)) {
      response.writeHead(404).end()
      return
    }
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(response)
  })
  await new Promise((resolve) => server.listen(PORT, resolve))
  return () =>
    new Promise((resolve) => {
      server.closeAllConnections()
      server.close(resolve)
    })
}
