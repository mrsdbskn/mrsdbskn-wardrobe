<script setup lang="ts">
import { Motion } from 'motion-v';
import { Check } from 'lucide-vue-next';
import { useM3Motion } from '@/composables/useM3Motion';

defineProps<{
  candidates: string[];
  selectedUrl: string;
}>();

const emit = defineEmits<{
  (e: 'select', url: string): void;
}>();

const { rubberbandElastic, triggerHaptic } = useM3Motion();

function onPick(url: string) {
  triggerHaptic(10);
  emit('select', url);
}
</script>

<template>
  <div v-if="candidates.length > 0" class="space-y-2">
    <div class="flex items-center justify-between text-xs text-zinc-400">
      <span>Studio Image Candidates</span>
      <span>Swipe to browse</span>
    </div>
    <div class="overflow-hidden rounded-2xl">
      <Motion
        drag="x"
        :drag-constraints="{ left: -Math.max(0, (candidates.length - 2) * 116), right: 0 }"
        :drag-elastic="rubberbandElastic"
        class="flex gap-2.5 cursor-grab active:cursor-grabbing py-1"
      >
        <button
          v-for="(url, idx) in candidates"
          :key="url"
          type="button"
          @click="onPick(url)"
          class="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-[#17171E] ring-2 transition-all"
          :class="
            selectedUrl === url
              ? 'ring-[#FF6D2E] scale-[1.02]'
              : 'ring-white/10 hover:ring-white/25'
          "
        >
          <img
            :src="url"
            :alt="`Studio candidate ${idx + 1}`"
            class="h-full w-full object-cover pointer-events-none"
            loading="lazy"
          />
          <span
            v-if="selectedUrl === url"
            class="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#FF6D2E] text-black"
          >
            <Check class="h-3.5 w-3.5 stroke-[2.6]" />
          </span>
        </button>
      </Motion>
    </div>
  </div>
</template>
