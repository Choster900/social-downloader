// On Linux and macOS, youtube-dl-exec installs the Python version of yt-dlp, which fails on systems
// without Python ("env: 'python3': No such file or directory"). This swaps it for yt-dlp's standalone
// build, which needs nothing else. Windows already gets the standalone yt-dlp.exe, so it is skipped.
import { createWriteStream } from 'node:fs'
import { chmod, rename, rm, stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const { YOUTUBE_DL_PATH, YOUTUBE_DL_SKIP_DOWNLOAD } = createRequire(import.meta.url)('youtube-dl-exec').constants

function standaloneAsset() {
  const { platform, arch } = process
  if (platform === 'darwin') return 'yt-dlp_macos'
  if (platform !== 'linux') return null
  // Alpine and other musl-based systems (common in Docker images) need the musl build
  const musl = !process.report?.getReport().header.glibcVersionRuntime
  const name = musl ? 'yt-dlp_musllinux' : 'yt-dlp_linux'
  if (arch === 'x64') return name
  if (arch === 'arm64') return `${name}_aarch64`
  return null
}

async function isStandalone(path) {
  // The Python version is ~3 MB; standalone builds are ~40 MB
  const info = await stat(path).catch(() => null)
  return !!info && info.size > 10 * 1024 * 1024
}

const asset = standaloneAsset()
if (asset && !YOUTUBE_DL_SKIP_DOWNLOAD && !(await isStandalone(YOUTUBE_DL_PATH))) {
  const tmp = `${YOUTUBE_DL_PATH}.download`
  try {
    const res = await fetch(`https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`)
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
    await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp))
    await chmod(tmp, 0o755)
    await rename(tmp, YOUTUBE_DL_PATH)
    console.log(`[yt-dlp] Installed standalone build: ${asset}`)
  } catch (error) {
    await rm(tmp, { force: true })
    console.warn(`[yt-dlp] Could not download ${asset} (${error.message}). Using the Python version, which needs python3.`)
  }
}
