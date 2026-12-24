import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { build, type Plugin } from 'vite'

const SOURCE_DIR = fileURLToPath(new URL('./src/service-worker', import.meta.url))
const ENTRY = join(SOURCE_DIR, 'sw.ts')
// At the root and without a hash: a service worker only controls pages below its own path, and browsers look for updates at the address it was registered with.
const OUTPUT_FILE = 'sw.js'
const PAGE_FILE = 'index.html'
const VERSION_LENGTH = 12
// Read by the browser to install or refresh the app, never by the page. Stored copies would install the previous release's colours and icons.
const INSTALL_FILES = /^(manifest.*\.webmanifest|icons\/.*)$/

interface PrecacheManifest {
  version: string
  files: string[]
}

function publicFiles(publicDir: string): string[] {
  return readdirSync(publicDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(publicDir.length + 1))
    .filter((name) => !INSTALL_FILES.test(name))
    .sort()
}

// Built on its own rather than as a second entry of the app: shared code would become an import, which a classic service worker can't have.
async function bundleWorker(manifest: PrecacheManifest): Promise<string> {
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    define: { __PRECACHE__: JSON.stringify(manifest) },
    build: { write: false, lib: { entry: ENTRY, formats: ['iife'], name: 'serviceWorker' } },
  })
  const outputs = Array.isArray(result) ? result : [result]
  for (const { output } of outputs as { output: { type: string; code?: string }[] }[]) {
    const chunk = output.find((file) => file.type === 'chunk')
    if (chunk?.code) return chunk.code
  }
  throw new Error('The service worker build produced no code')
}

/**
 * Emits the service worker with the list of files it stores. The version is a
 * hash of everything stored, so a build that changes any of it replaces the
 * cache.
 */
export function serviceWorker(): Plugin {
  let publicDir = ''
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir
    },
    buildStart() {
      for (const name of readdirSync(SOURCE_DIR)) this.addWatchFile(join(SOURCE_DIR, name))
    },
    async generateBundle(_options, bundle) {
      // Storybook loads this config too, and has no page to store.
      if (!bundle[PAGE_FILE]) return

      const hash = createHash('sha256')
      const files: string[] = []
      for (const [name, output] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b))) {
        hash.update(name).update(output.type === 'chunk' ? output.code : output.source)
        if (name !== PAGE_FILE) files.push(`/${name}`)
      }
      for (const name of publicFiles(publicDir)) {
        hash.update(name).update(readFileSync(join(publicDir, name)))
        files.push(`/${name}`)
      }
      const version = hash.digest('hex').slice(0, VERSION_LENGTH)
      this.emitFile({ type: 'asset', fileName: OUTPUT_FILE, source: await bundleWorker({ version, files }) })
    },
  }
}
