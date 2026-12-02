import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import ffmpegStatic from 'ffmpeg-static'
import youtubeDl from 'youtube-dl-exec'

interface RawFormat {
  format_id: string
  ext?: string
  width?: number | null
  height?: number | null
  vcodec?: string | null
  acodec?: string | null
  filesize?: number | null
  filesize_approx?: number | null
  tbr?: number | null
  protocol?: string
}

interface RawInfo {
  id: string
  title?: string
  uploader?: string
  uploader_id?: string
  channel?: string
  thumbnail?: string
  thumbnails?: { url: string }[]
  duration?: number
  formats?: RawFormat[]
  entries?: RawInfo[]
}

export const FORMAT_ID_RE = /^[\w.-]{1,100}$/
const MAX_FILESIZE = '500M'
const GIF_MAX_SECONDS = 60
const PREPARED_TTL_MS = 15 * 60_000

function binaries() {
  const config = useRuntimeConfig()
  return {
    // constants is missing from the package typings
    ytdlp: config.ytdlpPath || (youtubeDl as unknown as { constants: { YOUTUBE_DL_PATH: string } }).constants.YOUTUBE_DL_PATH,
    ffmpeg: config.ffmpegPath || (ffmpegStatic as unknown as string)
  }
}

function run(bin: string, args: string[], timeout: number) {
  return new Promise<string>((resolve, reject) => {
    execFile(bin, args, { timeout, maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => {
      if (error) return reject(Object.assign(error, { stderr: String(stderr) }))
      resolve(String(stdout))
    })
  })
}

function ytdlpArgs() {
  const { ytdlpCookies } = useRuntimeConfig()
  // Only the first video of multi-media posts; never fall back to the generic extractor
  const args = ['--no-warnings', '--no-playlist', '--playlist-items', '1', '--use-extractors', 'default,-generic']
  if (ytdlpCookies) args.push('--cookies', ytdlpCookies)
  return args
}

export async function getVideoInfo(url: string) {
  const stdout = await run(binaries().ytdlp, [...ytdlpArgs(), '--dump-single-json', '--', url], 90_000)
  const data = JSON.parse(stdout) as RawInfo
  return data.entries?.find(entry => entry?.formats?.length) ?? data
}

export function describeAuthor(info: RawInfo, platform: Platform) {
  const handle = platform === 'twitter' ? info.uploader_id : platform === 'instagram' ? info.channel : info.uploader
  const name = (platform === 'tiktok' ? info.channel : info.uploader) || handle || 'Unknown'
  return { name, handle: handle ? `@${handle}` : '' }
}

function codecName(vcodec?: string | null) {
  if (!vcodec || vcodec === 'none') return null
  const codec = vcodec.toLowerCase()
  if (/^(?:avc|h264)/.test(codec)) return 'H.264'
  if (/^(?:hev|hvc|h265|bytevc1)/.test(codec)) return 'H.265'
  if (/^vp0?9/.test(codec)) return 'VP9'
  if (/^av01/.test(codec)) return 'AV1'
  return null
}

// Non-breaking space keeps "~842 KB" together when the description wraps on phones
function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}\u00A0MB`
  return `${Math.max(1, Math.round(bytes / 1024))}\u00A0KB`
}

/** One option per quality + codec, best first. Skips audio-only, HLS duplicates and watermarked TikTok files. */
export function normalizeFormats(info: RawInfo): VideoFormat[] {
  const video = (info.formats ?? []).filter(f =>
    f.vcodec !== 'none' && !/watermark/i.test(f.format_id) && !/^download/i.test(f.format_id))
  const progressive = video.filter(f => !f.protocol?.includes('m3u8'))
  let pool = progressive.length ? progressive : video
  if (pool.some(f => f.height)) pool = pool.filter(f => f.height)
  else pool = pool.slice(-1) // yt-dlp sorts worst -> best

  const quality = (f: RawFormat) => f.width && f.height ? Math.min(f.width, f.height) : f.height ?? null
  const hasAudio = (f: RawFormat) => f.acodec !== 'none'
  const better = (a: RawFormat, b: RawFormat) =>
    Number(hasAudio(a)) - Number(hasAudio(b)) || (a.tbr ?? 0) - (b.tbr ?? 0)

  const best = new Map<string, RawFormat>()
  for (const f of pool) {
    const key = `${quality(f)}|${codecName(f.vcodec)}`
    const current = best.get(key)
    if (!current || better(f, current) > 0) best.set(key, f)
  }

  return [...best.values()]
    .sort((a, b) =>
      (quality(b) ?? 0) - (quality(a) ?? 0)
      || Number(codecName(b.vcodec) === 'H.264') - Number(codecName(a.vcodec) === 'H.264')
      || (b.tbr ?? 0) - (a.tbr ?? 0))
    .map((f) => {
      const height = quality(f)
      const size = f.filesize ?? f.filesize_approx
        ?? (f.tbr && info.duration ? f.tbr * 125 * info.duration : null)
      const description = [
        codecName(f.vcodec),
        f.width && f.height ? `${f.width}×${f.height}` : null,
        size ? `~${formatBytes(size)}` : null
      ].filter(Boolean).join(' · ') || 'MP4'
      return { id: f.format_id, label: height ? `${height}p` : 'Original', description, height }
    })
}

/** Fetches the cover server-side and inlines it, since some CDNs block hotlinking. */
export async function fetchThumbnail(info: RawInfo) {
  const candidates = [info.thumbnail, ...(info.thumbnails ?? []).map(t => t.url).reverse()]
    .filter((url, index, all): url is string => !!url?.startsWith('https://') && all.indexOf(url) === index)
    .slice(0, 3)

  for (const url of candidates) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
      const type = res.headers.get('content-type')?.split(';')[0] ?? ''
      if (!res.ok || !/^image\/(?:jpeg|png|webp|gif)$/.test(type)) continue
      const buffer = Buffer.from(await res.arrayBuffer())
      if (buffer.length <= 3 * 1024 * 1024) return `data:${type};base64,${buffer.toString('base64')}`
    } catch {
      // try the next candidate
    }
  }
  return null
}

/** Downloads (and merges audio when needed) into a fresh temp dir; converts to GIF on request. */
export async function downloadMedia(url: string, formatId: string, type: DownloadType) {
  const { ytdlp, ffmpeg } = binaries()
  const dir = await mkdtemp(join(tmpdir(), 'social-dl-'))
  try {
    await run(ytdlp, [
      ...ytdlpArgs(),
      '-f', `${formatId}[acodec!=?none]/${formatId}+bestaudio/${formatId}`,
      '--merge-output-format', 'mp4',
      '--ffmpeg-location', ffmpeg,
      '--max-filesize', MAX_FILESIZE,
      '--no-part',
      '-o', join(dir, '%(id)s.%(ext)s'),
      '--', url
    ], 10 * 60_000)

    const [name] = await readdir(dir)
    if (!name) throw createError({ statusCode: 413, message: `This video is larger than ${MAX_FILESIZE}B.` })
    let file = join(dir, name)

    if (type === 'gif') {
      const gif = join(dir, `${name.slice(0, -extname(name).length)}.gif`)
      await run(ffmpeg, [
        '-y', '-i', file, '-t', String(GIF_MAX_SECONDS),
        '-vf', 'fps=15,scale=\'min(480,iw)\':-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse',
        '-loop', '0', gif
      ], 5 * 60_000)
      file = gif
    }

    return { dir, file, id: name.slice(0, -extname(name).length), ext: extname(file).slice(1), size: (await stat(file)).size }
  } catch (error) {
    await removeDir(dir)
    throw error
  }
}

export function removeDir(dir: string) {
  return rm(dir, { recursive: true, force: true }).catch(() => {})
}

interface PreparedFile {
  dir: string
  file: string
  filename: string
  mime: string
  size: number
  timer: ReturnType<typeof setTimeout>
}

const prepared = new Map<string, PreparedFile>()

/** Keeps a downloaded file for a single later GET; unclaimed files are deleted after the TTL. */
export function storePrepared(file: Omit<PreparedFile, 'timer'>) {
  const token = randomUUID()
  const timer = setTimeout(() => {
    prepared.delete(token)
    removeDir(file.dir)
  }, PREPARED_TTL_MS)
  timer.unref?.()
  prepared.set(token, { ...file, timer })
  return token
}

export function takePrepared(token: string) {
  const file = prepared.get(token)
  if (!file) return null
  prepared.delete(token)
  clearTimeout(file.timer)
  return file
}

/** Maps yt-dlp / ffmpeg failures to an HTTP error with a message that is safe to show in the UI. */
export function toHttpError(error: unknown) {
  if (isError(error)) return error

  const err = error as { code?: string, killed?: boolean, stderr?: string, message?: string }
  const text = err.stderr || err.message || ''
  console.error('[downloader]', text.split('\n').find(line => line.startsWith('ERROR:')) ?? text)

  const fail = (statusCode: number, message: string) => createError({ statusCode, message })
  if (err.code === 'ENOENT') return fail(500, 'yt-dlp or ffmpeg is missing. Reinstall dependencies with npm install.')
  if (/python3?\W*:? No such file|python3?: not found/i.test(text)) {
    return fail(500, 'The installed yt-dlp needs Python 3. Run npm install again to get the standalone yt-dlp, or install python3.')
  }
  if (err.killed) return fail(504, 'The download took too long. Please try again.')
  if (/private/i.test(text)) return fail(403, 'This post is private.')
  if (/login|cookies|empty media response|rate.?limit/i.test(text)) {
    return fail(403, 'This post needs a logged-in session (common on Instagram). Set NUXT_YTDLP_COOKIES to a cookies.txt file and try again.')
  }
  if (/requested format is not available/i.test(text)) return fail(400, 'That quality is no longer available. Search the link again.')
  if (/no video|unsupported url|not found|404|does not exist|unable to extract|no suitable extractor/i.test(text)) {
    return fail(404, 'No video was found at this link. Check that the post exists and contains a video.')
  }
  return fail(502, 'Could not get this video right now. Please try again later.')
}
