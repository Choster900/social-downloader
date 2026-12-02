export default defineEventHandler(async (event): Promise<VideoInfo> => {
  const body = await readBody<{ url?: unknown }>(event)
  const url = typeof body?.url === 'string' ? body.url.trim() : ''
  const platform = detectPlatform(url)
  if (!platform) {
    throw createError({ statusCode: 400, message: 'Paste a valid TikTok, Instagram or X (Twitter) link.' })
  }

  try {
    const info = await getVideoInfo(url)
    const formats = normalizeFormats(info)
    if (!formats.length) {
      throw createError({ statusCode: 404, message: 'No downloadable video was found in this post.' })
    }

    return {
      url,
      platform,
      id: info.id,
      title: info.title || 'Untitled',
      author: describeAuthor(info, platform),
      duration: info.duration ?? null,
      thumbnail: await fetchThumbnail(info),
      formats,
      canGif: platform === 'twitter' && (info.duration ?? 0) <= 60
    }
  } catch (error) {
    throw toHttpError(error)
  }
})
