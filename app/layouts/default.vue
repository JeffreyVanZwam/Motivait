<script setup lang="ts">
const route = useRoute()
const entered = ref(false)

function allowMotion() {
  return import.meta.client && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

watch(() => route.fullPath, async () => {
  if (!allowMotion()) return
  entered.value = false
  await nextTick()
  entered.value = true
})
</script>

<template>
  <div class="flex h-dvh overflow-hidden bg-canvas text-ink">
    <AppSidebar />
    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
      <AppHeader />
      <main class="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 pb-[max(4.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pb-10">
        <div :key="route.fullPath" :class="entered ? 'page-in' : undefined">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>
