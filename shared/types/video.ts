export type DownloadType = 'video' | 'gif'

export interface VideoFormat {
  id: string
  label: string
  description: string
  height: number | null
}

export interface VideoInfo {
  url: string
  platform: Platform
  id: string
  title: string
  author: { name: string, handle: string }
  duration: number | null
  thumbnail: string | null
  formats: VideoFormat[]
  canGif: boolean
}

export interface PreparedDownload {
  token: string
  filename: string
  size: number
}
