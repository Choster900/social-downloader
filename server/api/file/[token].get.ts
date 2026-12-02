import { createReadStream } from 'node:fs'

export default defineEventHandler((event) => {
  const token = getRouterParam(event, 'token') ?? ''
  const prepared = takePrepared(token)
  if (!prepared) {
    throw createError({ statusCode: 404, message: 'This download has expired. Please try again.' })
  }

  setResponseHeaders(event, {
    'Content-Type': prepared.mime,
    'Content-Length': String(prepared.size),
    'Content-Disposition': `attachment; filename="${prepared.filename}"`,
    'Cache-Control': 'no-store'
  })

  // Single use: the temp dir is removed once the file has been sent (or the client aborts)
  const stream = createReadStream(prepared.file)
  stream.once('close', () => removeDir(prepared.dir))
  return sendStream(event, stream)
})
