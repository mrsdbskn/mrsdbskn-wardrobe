<script setup lang="ts">
import { ref } from 'vue';
import { Sparkles, WashingMachine, CheckCircle2 } from 'lucide-vue-next';
import type { WardrobeItemWithStats } from '@atelier/shared';
import { useM3Motion } from '@/composables/useM3Motion';
import BlurIconTransition from '@/components/common/BlurIconTransition.vue';

const props = defineProps<{
  item: WardrobeItemWithStats;
}>();

const emit = defineEmits<{
  (e: 'toggleLaundry', itemId: string): void;
  (e: 'stylePiece', itemId: string): void;
}>();

const { pulseTarget, triggerHaptic } = useM3Motion();
const laundryBtnRef = ref<HTMLButtonElement | null>(null);

function handleLaundry() {
  pulseTarget(laundryBtnRef.value);
  emit('toggleLaundry', props.item.id);
}

function handleStylePiece() {
  triggerHaptic(10);
  emit('stylePiece', props.item.id);
}
</script>

<template>
  <article
    class="group relative flex flex-col justify-between rounded-[24px] bg-[#0E0E12] border border-white/10 p-3.5 transition-colors hover:border-white/20"
    :class="item.in_laundry ? 'opacity-65' : ''"
  >
    <!-- Top Bar: Category & Laundry Toggle -->
    <div class="flex items-center justify-between gap-2">
      <span class="rounded-full bg-[#17171E] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
        {{ item.category }}
      </span>

      <button
        ref="laundryBtnRef"
        type="button"
        @click="handleLaundry"
        :aria-label="item.in_laundry ? 'Mark clean' : 'Move to laundry'"
        class="flex h-9 w-9 items-center justify-center rounded-full transition-colors"
        :class="
          item.in_laundry
            ? 'bg-[#38BDF8]/20 text-[#38BDF8] ring-1 ring-[#38BDF8]/40'
            : 'bg-[#17171E] text-zinc-400 hover:text-white'
        "
      >
        <BlurIconTransition :icon-key="item.in_laundry">
          <WashingMachine v-if="item.in_laundry" class="h-4 w-4" />
          <CheckCircle2 v-else class="h-4 w-4" />
        </BlurIconTransition>
      </button>
    </div>

    <!-- Studio Cutout Visual -->
    <div class="my-3 flex h-28 items-center justify-center">
      <img
        :src="item.resolved_image_url"
        :alt="item.name"
        class="max-h-full max-w-full object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.9)]"
        loading="lazy"
      />
    </div>

    <!-- Metadata & CPW -->
    <div class="space-y-2">
      <div>
        <h3 class="truncate text-sm font-medium text-white">{{ item.name }}</h3>
        <div class="mt-0.5 flex items-center justify-between text-[11px] text-zinc-400">
          <span class="flex items-center gap-1.5 truncate">
            <span
              class="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/20"
              :style="{ backgroundColor: item.primary_hex }"
            />
            {{ item.brand || 'Atelier' }}
          </span>
          <span>{{ item.total_wears }} wears</span>
        </div>
      </div>

      <div class="flex items-center justify-between border-t border-white/8 pt-2">
        <span class="font-mono text-[11px] text-zinc-300">
          <template v-if="item.cost_per_wear !== null">
            {{ item.currency }} {{ item.cost_per_wear.toFixed(0) }}/wear
          </template>
          <template v-else>—</template>
        </span>

        <button
          type="button"
          @click="handleStylePiece"
          class="inline-flex items-center gap-1 rounded-full bg-[#17171E] px-2.5 py-1 text-[11px] font-medium text-[#FF6D2E] hover:bg-[#FF6D2E] hover:text-black transition-colors"
        >
          <Sparkles class="h-3 w-3" />
          Style
        </button>
      </div>
    </div>
  </article>
</template>
