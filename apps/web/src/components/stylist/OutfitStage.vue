<script setup lang="ts">
import { ref } from 'vue';
import { Motion } from 'motion-v';
import { Bookmark, CheckCircle2, RefreshCw, Sparkles } from 'lucide-vue-next';
import {
  M3_MASK_INITIAL,
  M3_MASK_VISIBLE,
  useM3Motion,
} from '@/composables/useM3Motion';
import { useStylistStore } from '@/stores/stylist';
import { useWearLogsStore } from '@/stores/wearLogs';

const emit = defineEmits<{
  (e: 'logged'): void;
  (e: 'savedLookbook'): void;
}>();

const stylist = useStylistStore();
const wearLogs = useWearLogsStore();
const { maskTransition, staggerDelay, pulseTarget, triggerHaptic } = useM3Motion();

const woreBtnRef = ref<HTMLButtonElement | null>(null);
const loggedToday = ref(false);
const savedLookbook = ref(false);

async function handleWoreToday() {
  if (!stylist.activeOutfit) return;
  pulseTarget(woreBtnRef.value);
  await wearLogs.logOutfit({
    item_ids: stylist.activeOutfit.item_ids,
    occasion: stylist.occasion,
    location_name: stylist.weather?.location_name ?? 'Zurich, CH',
    temp_c: stylist.weather?.temp_c ?? null,
    weather_code: stylist.weather?.weather_code ?? null,
    notes: stylist.activeOutfit.title,
  });
  loggedToday.value = true;
  emit('logged');
  setTimeout(() => {
    loggedToday.value = false;
  }, 2400);
}

async function handleSaveLookbook() {
  triggerHaptic(10);
  await stylist.saveCurrentToLookbook();
  savedLookbook.value = true;
  emit('savedLookbook');
  setTimeout(() => {
    savedLookbook.value = false;
  }, 2200);
}

function handleSwap(itemId: string) {
  triggerHaptic(8);
  stylist.swapOutfitItem(itemId);
}
</script>

<template>
  <Motion
    v-if="stylist.activeOutfit"
    :key="stylist.activeOutfit.title + stylist.activeOutfit.item_ids.join('-')"
    :initial="M3_MASK_INITIAL"
    :animate="M3_MASK_VISIBLE"
    :transition="maskTransition()"
    class="relative overflow-hidden rounded-[28px] bg-[#0E0E12] border border-white/10 p-5 space-y-5"
  >
    <!-- Stage Header -->
    <div class="flex items-start justify-between gap-3">
      <div class="space-y-1">
        <div class="inline-flex items-center gap-1.5 rounded-full bg-[#FF6D2E]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#FF6D2E]">
          <Sparkles class="h-3 w-3" />
          Formality {{ stylist.activeOutfit.formality_score }}/5
        </div>
        <h3 class="text-lg font-semibold tracking-tight text-white">
          {{ stylist.activeOutfit.title }}
        </h3>
      </div>

      <button
        type="button"
        @click="handleSaveLookbook"
        class="flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#17171E] px-3.5 text-xs font-medium text-zinc-200 ring-1 ring-white/10 hover:ring-white/25"
      >
        <Bookmark class="h-3.5 w-3.5" :class="savedLookbook ? 'fill-[#FF6D2E] text-[#FF6D2E]' : ''" />
        {{ savedLookbook ? 'Saved' : 'Lookbook' }}
      </button>
    </div>

    <!-- Staggered Top-to-Bottom Piece Reveal (45ms) -->
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <Motion
        v-for="(item, idx) in stylist.activeItems"
        :key="item.id"
        :initial="{ opacity: 0, y: 14 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ delay: staggerDelay(idx), duration: 0.28 }"
        class="group relative flex flex-col justify-between rounded-2xl bg-[#17171E] p-3 ring-1 ring-white/8"
      >
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
            {{ item.category }}
          </span>
          <button
            type="button"
            @click="handleSwap(item.id)"
            title="Swap piece"
            class="flex h-7 w-7 items-center justify-center rounded-full bg-[#0E0E12] text-zinc-400 hover:text-white"
          >
            <RefreshCw class="h-3.5 w-3.5" />
          </button>
        </div>

        <div class="my-2 flex h-24 items-center justify-center">
          <img
            :src="item.resolved_image_url"
            :alt="item.name"
            class="max-h-full max-w-full object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.85)]"
          />
        </div>

        <div>
          <div class="truncate text-xs font-medium text-white">{{ item.name }}</div>
          <div class="mt-1 flex items-center justify-between text-[11px] text-zinc-400">
            <span class="flex items-center gap-1.5">
              <span
                class="h-2.5 w-2.5 rounded-full ring-1 ring-white/20"
                :style="{ backgroundColor: item.primary_hex }"
              />
              {{ item.brand || 'Atelier' }}
            </span>
            <span
              v-if="stylist.activeOutfit.revived_item_id === item.id"
              class="text-[10px] font-semibold text-[#38BDF8]"
            >
              Revived
            </span>
          </div>
        </div>
      </Motion>
    </div>

    <!-- Styling Rationale & Harmony -->
    <div class="rounded-2xl bg-[#000000]/70 p-4 ring-1 ring-white/8 space-y-2">
      <p class="text-sm leading-relaxed text-zinc-200">
        {{ stylist.activeOutfit.rationale }}
      </p>
      <div class="flex flex-wrap gap-2 pt-1 text-[11px] text-zinc-400">
        <span class="rounded-full bg-[#17171E] px-2.5 py-1">
          {{ stylist.activeOutfit.color_harmony }}
        </span>
        <span class="rounded-full bg-[#17171E] px-2.5 py-1">
          {{ stylist.activeOutfit.metal_harmony }}
        </span>
      </div>
    </div>

    <!-- 1-Tap Wore Today CTA (Pulse to Confirm + Haptic) -->
    <button
      ref="woreBtnRef"
      type="button"
      @click="handleWoreToday"
      class="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors"
      :class="
        loggedToday
          ? 'bg-emerald-500 text-black'
          : 'bg-[#FF6D2E] text-black hover:bg-[#ff7d45]'
      "
    >
      <CheckCircle2 class="h-4.5 w-4.5" />
      <span>{{ loggedToday ? 'Logged for Today' : 'Wore Today — Log with Weather' }}</span>
    </button>
  </Motion>
</template>
