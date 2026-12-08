<script setup lang="ts">
const route = useRoute()
const id = computed(() => String(route.params.id))
</script>

<template>
  <ChatThread module="team" :conversation-id="id" />
</template>
