<script setup lang="ts">
import type { FormError } from '@nuxt/ui'

interface QualityOption {
  value: string
  label: string
  description: string
}

const PLATFORMS: Record<Platform, { label: string, icon: string }> = {
  tiktok: { label: 'TikTok', icon: 'i-simple-icons-tiktok' },
  instagram: { label: 'Instagram Reels', icon: 'i-simple-icons-instagram' },
  twitter: { label: 'X / Twitter', icon: 'i-simple-icons-x' }
}

const toast = useToast()

const state = reactive({ url: '' })
const info = ref<VideoInfo | null>(null)
const selected = ref<string>()
const error = ref('')
const loading = ref(false)
const downloading = ref(false)

const detected = computed(() => detectPlatform(state.url))

// Each option value is "<type>:<formatId>"
const options = computed<QualityOption[]>(() => {
  if (!info.value) return []
  const items: QualityOption[] = info.value.formats.map(format => ({
    value: `video:${format.id}`,
    label: format.label,
    description: format.description
  }))
  if (info.value.canGif) {
    // Smallest quality that still covers the 480px GIF width
    const source = info.value.formats.findLast(format => (format.height ?? 0) >= 480) ?? info.value.formats[0]!
    items.push({ value: `gif:${source.id}`, label: 'GIF', description: 'Animated · max 480px wide' })
  }
  return items
})

const selectedIsHevc = computed(() =>
  options.value.find(option => option.value === selected.value)?.description.includes('H.265') ?? false)

function validate(form: typeof state): FormError[] {
  return detectPlatform(form.url) ? [] : [{ name: 'url', message: 'Paste a TikTok, Instagram or X (Twitter) link' }]
}

function errorMessage(err: unknown) {
  return (err as { data?: { message?: string } }).data?.message || 'Something went wrong. Please try again.'
}

function formatDuration(seconds: number) {
  const total = Math.round(seconds)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

async function search() {
  error.value = ''
  info.value = null
  loading.value = true
  try {
    info.value = await $fetch<VideoInfo>('/api/info', { method: 'POST', body: { url: state.url } })
    selected.value = options.value[0]?.value
  } catch (err) {
    error.value = errorMessage(err)
  } finally {
    loading.value = false
  }
}

async function paste() {
  try {
    state.url = (await navigator.clipboard.readText()).trim()
    if (detected.value) await search()
  } catch {
    toast.add({ title: 'Clipboard not available', description: 'Paste the link with Ctrl+V instead.', color: 'warning' })
  }
}

function clear() {
  state.url = ''
  info.value = null
  error.value = ''
}

async function download() {
  if (!info.value || !selected.value) return
  const [type, formatId] = selected.value.split(':') as [DownloadType, string]
  const label = info.value.formats.find(format => format.id === formatId)?.label

  downloading.value = true
  try {
    const { token, filename } = await $fetch<PreparedDownload>('/api/download', {
      method: 'POST',
      body: { url: info.value.url, formatId, type, label }
    })
    window.location.assign(`/api/file/${token}`)
    toast.add({ title: 'Download started', description: filename, color: 'success', icon: 'i-lucide-circle-check' })
  } catch (err) {
    toast.add({ title: 'Download failed', description: errorMessage(err), color: 'error', icon: 'i-lucide-circle-x' })
  } finally {
    downloading.value = false
  }
}
</script>

<template>
  <div>
    <UPageHero
      title="Download from TikTok, Instagram & X"
      description="Paste a link, pick a quality and save it. No TikTok watermark, X GIFs as real .gif files."
      :ui="{
        container: 'py-8 sm:py-12 lg:py-14 gap-6 sm:gap-y-8',
        headline: 'mb-3',
        title: 'text-3xl sm:text-4xl lg:text-5xl',
        description: 'mt-3 text-base sm:text-lg',
        body: 'mt-6'
      }"
    >
      <template #headline>
        <div class="flex flex-wrap justify-center gap-2">
          <UBadge
            v-for="(platform, key) in PLATFORMS"
            :key="key"
            :icon="platform.icon"
            :label="platform.label"
            color="neutral"
            variant="outline"
          />
        </div>
      </template>

      <UForm
        :state="state"
        :validate="validate"
        :validate-on="['change']"
        class="mx-auto flex w-full max-w-2xl flex-col gap-3 sm:flex-row sm:items-start"
        @submit="search"
      >
        <UFormField
          name="url"
          class="flex-1"
        >
          <UInput
            v-model="state.url"
            :icon="detected ? PLATFORMS[detected].icon : 'i-lucide-link'"
            placeholder="Paste a TikTok, Reel or X link"
            size="lg"
            class="w-full"
            autofocus
            :ui="{ base: state.url ? 'pe-10' : 'pe-24', trailing: 'pe-1' }"
          >
            <template #trailing>
              <UButton
                v-if="state.url"
                color="neutral"
                variant="link"
                icon="i-lucide-x"
                aria-label="Clear"
                @click="clear"
              />
              <UButton
                v-else
                color="neutral"
                variant="link"
                icon="i-lucide-clipboard-paste"
                label="Paste"
                @click="paste"
              />
            </template>
          </UInput>
        </UFormField>

        <UButton
          type="submit"
          size="lg"
          icon="i-lucide-search"
          label="Search"
          :loading="loading"
          class="justify-center"
        />
      </UForm>
    </UPageHero>

    <UContainer
      v-if="error || loading || info"
      class="max-w-2xl pb-8 sm:pb-12"
    >
      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Couldn't load this video"
        :description="error"
      />

      <UCard
        v-else-if="loading"
        :ui="{ body: 'p-4 sm:p-5' }"
      >
        <div class="flex gap-3 sm:gap-4">
          <USkeleton class="size-20 shrink-0 rounded-md sm:size-24" />
          <div class="flex-1 space-y-2">
            <USkeleton class="h-8 w-40" />
            <USkeleton class="h-4 w-full" />
            <USkeleton class="h-4 w-2/3" />
          </div>
        </div>
        <div class="mt-4 grid grid-cols-2 gap-2">
          <USkeleton
            v-for="n in 4"
            :key="n"
            class="h-14"
          />
        </div>
      </UCard>

      <UCard
        v-else-if="info"
        :ui="{ body: 'p-4 sm:p-5', footer: 'p-4 sm:px-5' }"
      >
        <div class="flex gap-3 sm:gap-4">
          <img
            v-if="info.thumbnail"
            :src="info.thumbnail"
            :alt="info.title"
            class="size-20 shrink-0 rounded-md object-cover sm:size-24"
          >
          <div class="min-w-0 flex-1 space-y-2">
            <UUser
              :name="info.author.name"
              :description="info.author.handle"
              :avatar="{ icon: PLATFORMS[info.platform].icon }"
              size="sm"
            />
            <p class="line-clamp-2 text-sm text-muted">
              {{ info.title }}
            </p>
            <div class="flex flex-wrap gap-2">
              <UBadge
                :icon="PLATFORMS[info.platform].icon"
                :label="PLATFORMS[info.platform].label"
                color="neutral"
                variant="soft"
                size="sm"
              />
              <UBadge
                v-if="info.duration"
                icon="i-lucide-clock"
                :label="formatDuration(info.duration)"
                color="neutral"
                variant="soft"
                size="sm"
              />
            </div>
          </div>
        </div>

        <USeparator class="my-4" />

        <URadioGroup
          v-model="selected"
          :items="options"
          legend="Choose quality"
          variant="card"
          size="sm"
          :ui="{ fieldset: 'grid grid-cols-2 gap-2', legend: 'mb-2' }"
        />

        <UAlert
          v-if="selectedIsHevc"
          class="mt-3"
          color="neutral"
          variant="subtle"
          icon="i-lucide-info"
          description="H.265 files may not play on older devices. Choose an H.264 option for best compatibility."
        />

        <template #footer>
          <UButton
            block
            size="lg"
            icon="i-lucide-download"
            :label="downloading ? 'Preparing your file…' : 'Download'"
            :loading="downloading"
            :disabled="!selected"
            @click="download"
          />
        </template>
      </UCard>
    </UContainer>

    <UPageSection
      v-if="!info && !loading"
      :ui="{ container: 'py-2 sm:py-4 lg:py-6 gap-0', features: 'grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6' }"
      :features="[{
        icon: 'i-lucide-clipboard-paste',
        title: '1. Paste the link',
        description: 'Copy the share link of a TikTok, Reel or X post.'
      }, {
        icon: 'i-lucide-sliders-horizontal',
        title: '2. Pick a quality',
        description: 'From the original resolution to smaller files.'
      }, {
        icon: 'i-lucide-download',
        title: '3. Download',
        description: 'MP4 with audio, or an animated GIF for X posts.'
      }]"
    />
  </div>
</template>
