export type Platform = 'tiktok' | 'instagram' | 'twitter'

const PLATFORM_HOSTS: Record<Platform, RegExp> = {
  tiktok: /(?:^|\.)tiktok\.com$/,
  instagram: /(?:^|\.)instagram\.com$/,
  twitter: /(?:^|\.)(?:twitter|x)\.com$/
}

/** Returns the platform of a link, or null when it is not an http(s) TikTok / Instagram / X link. */
export function detectPlatform(input: string): Platform | null {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const host = url.hostname.toLowerCase()
  for (const [platform, re] of Object.entries(PLATFORM_HOSTS)) {
    if (re.test(host)) return platform as Platform
  }
  return null
}
