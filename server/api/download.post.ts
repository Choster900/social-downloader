const MIME_TYPES: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  gif: 'image/gif'
}

export default defineEventHandler(async (event): Promise<PreparedDownload> => {
  const body = await readBody<{ url?: unknown, formatId?: unknown, type?: unknown, label?: unknown }>(event)
  const url = typeof body?.url === 'string' ? body.url.trim() : ''
  const formatId = typeof body?.formatId === 'string' ? body.formatId : ''
  const type: DownloadType = body?.type === 'gif' ? 'gif' : 'video'
  const label = typeof body?.label === 'string' ? body.label.replace(/[^\w-]/g, '').slice(0, 20) : ''

  const platform = detectPlatform(url)
  if (!platform || !FORMAT_ID_RE.test(formatId)) {
    throw createError({ statusCode: 400, message: 'Invalid link or quality.' })
  }
  if (type === 'gif' && platform !== 'twitter') {
    throw createError({ statusCode: 400, message: 'GIF conversion is only available for X (Twitter) posts.' })
  }

  try {
    const media = await downloadMedia(url, formatId, type)
    const filename = [platform, media.id.replace(/[^\w-]/g, ''), type === 'gif' ? '' : label]
      .filter(Boolean).join('_') + `.${media.ext}`

    const token = storePrepared({
      dir: media.dir,
      file: media.file,
      filename,
      mime: MIME_TYPES[media.ext] ?? 'application/octet-stream',
      size: media.size
    })
    return { token, filename, size: media.size }
  } catch (error) {
    throw toHttpError(error)
  }
})
