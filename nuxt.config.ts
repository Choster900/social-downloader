// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/ui'
  ],

  devtools: {
    enabled: true
  },

  css: ['~/assets/css/main.css'],

  ui: {
    eslint: {
      rules: {
        'no-unknown-classes': 'error',
        'no-conflicting-classes': 'error',
        'no-palette-colors': 'error'
      }
    }
  },

  // Server-only settings, overridable with NUXT_YTDLP_PATH, NUXT_FFMPEG_PATH and NUXT_YTDLP_COOKIES
  runtimeConfig: {
    ytdlpPath: '',
    ffmpegPath: '',
    ytdlpCookies: ''
  },

  routeRules: {
    '/': { prerender: true }
  },

  compatibilityDate: '2026-06-30',

  nitro: {
    // Keep these packages out of the server bundle so their bundled binaries (yt-dlp.exe, ffmpeg.exe) resolve
    externals: {
      external: ['youtube-dl-exec', 'ffmpeg-static'],
      traceInclude: [
        'node_modules/youtube-dl-exec/bin/yt-dlp.exe',
        'node_modules/youtube-dl-exec/bin/yt-dlp',
        'node_modules/ffmpeg-static/ffmpeg.exe',
        'node_modules/ffmpeg-static/ffmpeg'
      ]
    }
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  }
})
