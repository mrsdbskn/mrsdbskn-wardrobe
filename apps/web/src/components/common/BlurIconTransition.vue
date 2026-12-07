<script setup lang="ts">
defineProps<{
  iconKey: string | number | boolean;
}>();
</script>

<template>
  <span class="relative inline-flex items-center justify-center">
    <Transition name="blur-icon" mode="out-in">
      <span :key="String(iconKey)" class="inline-flex items-center justify-center">
        <slot />
      </span>
    </Transition>
  </span>
</template>

<style scoped>
.blur-icon-enter-active,
.blur-icon-leave-active {
  transition:
    opacity 180ms cubic-bezier(0.2, 0.9, 0.2, 1),
    filter 180ms cubic-bezier(0.2, 0.9, 0.2, 1),
    transform 180ms cubic-bezier(0.2, 0.9, 0.2, 1);
}

.blur-icon-enter-from,
.blur-icon-leave-to {
  opacity: 0;
  filter: blur(4px);
  transform: scale(0.85);
}
</style>
