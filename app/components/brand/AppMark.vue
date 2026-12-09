<script setup lang="ts">
defineProps<{
  mark?: boolean
}>()
</script>

<template>
  <img
    :src="mark ? '/brand/logo-mark.png' : '/brand/logo.png'"
    alt=""
    class="shrink-0 object-contain"
  >
</template>
