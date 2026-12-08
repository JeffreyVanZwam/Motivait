<script setup lang="ts">
const { id, mode } = useTheme()

useHead(computed(() => ({
  htmlAttrs: { 'data-theme': id.value, 'data-mode': mode.value },
  meta: [{ key: 'theme-color', name: 'theme-color', content: mode.value === 'dark' ? '#121214' : '#e6e6eb' }],
})))
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
