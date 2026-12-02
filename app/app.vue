<script setup lang="ts">
useHead({
  meta: [
    { name: 'viewport', content: 'width=device-width, initial-scale=1' }
  ],
  link: [
    { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }
  ],
  htmlAttrs: {
    lang: 'en'
  }
})

useSeoMeta({
  title: 'Clipnest',
  description: 'Download TikTok videos, Instagram Reels and X (Twitter) videos and GIFs in the quality you want.'
})
</script>

<template>
  <UApp>
    <!-- Full-height column: the footer stays at the bottom of the screen and the page only scrolls when the content is taller -->
    <div class="flex min-h-dvh flex-col">
      <UHeader :toggle="false">
        <template #title>
          <img
            src="/favicon.svg"
            alt=""
            class="size-7"
          >
          <span>Clipnest</span>
        </template>

        <template #right>
          <UColorModeButton />
        </template>
      </UHeader>

      <UMain class="min-h-0 flex-1">
        <NuxtPage />
      </UMain>

      <UFooter :ui="{ container: 'py-4 lg:py-4' }">
        <template #left>
          <p class="text-sm text-muted">
            For personal use only. Respect the rights of content creators.
          </p>
        </template>
      </UFooter>
    </div>
  </UApp>
</template>
