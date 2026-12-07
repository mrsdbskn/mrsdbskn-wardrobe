<script setup lang="ts">
import { Motion } from 'motion-v';
import { WARDROBE_CATEGORIES, type WardrobeCategory } from '@atelier/shared';
import { useM3Motion } from '@/composables/useM3Motion';

defineProps<{
  modelValue: WardrobeCategory | 'all';
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: WardrobeCategory | 'all'): void;
}>();

const { rubberbandElastic, triggerHaptic } = useM3Motion();

const tabs: Array<WardrobeCategory | 'all'> = ['all', ...WARDROBE_CATEGORIES];

function pick(cat: WardrobeCategory | 'all') {
  triggerHaptic(8);
  emit('update:modelValue', cat);
}
</script>

<template>
  <div class="overflow-hidden">
    <Motion
      drag="x"
      :drag-constraints="{ left: -340, right: 0 }"
      :drag-elastic="rubberbandElastic"
      class="flex gap-2 py-1 cursor-grab active:cursor-grabbing"
    >
      <button
        v-for="cat in tabs"
        :key="cat"
        type="button"
        @click="pick(cat)"
        class="min-h-[42px] shrink-0 rounded-full px-4 text-xs font-medium capitalize transition-colors"
        :class="
          modelValue === cat
            ? 'bg-[#FF6D2E] text-black font-semibold'
            : 'bg-[#17171E] text-zinc-300 ring-1 ring-white/8 hover:text-white'
        "
      >
        {{ cat === 'all' ? 'All Pieces' : cat }}
      </button>
    </Motion>
  </div>
</template>
