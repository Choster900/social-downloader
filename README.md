# Social Downloader

Paste a TikTok, Instagram Reel or X (Twitter) link, pick a quality and download it.
X posts can also be saved as real animated `.gif` files.

Built with [Nuxt](https://nuxt.com) + [Nuxt UI](https://ui.nuxt.com) (Tailwind CSS). Downloads are handled by
[yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org), which `npm install` downloads automatically.

## Setup

```bash
npm install
npm run dev        # http://localhost:3000
```

Use **npm** (pnpm blocks the install scripts that download the yt-dlp and ffmpeg binaries).

Works on Windows, macOS and Linux (including Docker/Alpine). On macOS and Linux, `npm install` fetches the
standalone yt-dlp build (`scripts/install-ytdlp.mjs`), so Python is not needed. If you ever see
`env: 'python3': No such file or directory`, run `npm install` again in that environment.

Production:

```bash
npm run build
node .output/server/index.mjs
```

## Instagram (and private posts)

Instagram often refuses to serve videos without a logged-in session. If you see
"This post needs a logged-in session":

1. Install a browser extension that exports cookies in Netscape format (e.g. "Get cookies.txt LOCALLY").
2. While logged in to instagram.com, export the cookies to a file, e.g. `cookies.txt`.
3. Create `.env` (see `.env.example`) with `NUXT_YTDLP_COOKIES=./cookies.txt` and restart the server.

Keep that file private: it gives access to your account.

## Keeping yt-dlp up to date

Sites change often. If downloads start failing, update yt-dlp:

```bash
node_modules/youtube-dl-exec/bin/yt-dlp.exe -U
```

## How it works

- `POST /api/info` reads the post with yt-dlp and returns its qualities (TikTok watermarked files are skipped).
- `POST /api/download` downloads the chosen quality into a temp folder (merging audio with ffmpeg when needed,
  or converting to GIF), then returns a one-time token.
- `GET /api/file/:token` streams the file to the browser and deletes it. Unclaimed files are removed after 15 minutes.

For personal use only. Respect the rights of content creators and each platform's terms.
