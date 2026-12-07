<script setup lang="ts">
import { onMounted, ref } from 'vue';
import {
  CloudRain,
  CloudSun,
  Lock,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-vue-next';
import { useStylistStore } from '@/stores/stylist';
import { useM3Motion } from '@/composables/useM3Motion';
import BlurIconTransition from '@/components/common/BlurIconTransition.vue';
import OutfitStage from './OutfitStage.vue';
import AdvancedContextSheet from './AdvancedContextSheet.vue';

const stylist = useStylistStore();
const { triggerHaptic } = useM3Motion();
const advancedOpen = ref(false);

const quickOccasions = [
  'Smart Casual',
  'Studio Work',
  'Dinner & Gallery',
  'Weekend Travel',
];

onMounted(async () => {
  if (!stylist.weather) {
    await stylist.refreshWeather();
  }
  if (!stylist.activeOutfit) {
    await stylist.generateOutfit();
  }
});

function selectOccasion(label: string) {
  triggerHaptic(8);
  stylist.occasion = label;
}

async function handleGenerate() {
  triggerHaptic(12);
  await stylist.generateOutfit();
}
</script>

<template>
  <section class="space-y-5">
    <!-- Calm 3-Input Header (Hick's Law) -->
    <div class="rounded-[28px] bg-[#0E0E12] border border-white/10 p-5 space-y-4">
      <div class="flex items-center justify-between gap-3">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FF6D2E]">
            Atelier Stylist
          </p>
          <h1 class="text-2xl font-semibold tracking-tight text-white">Style Me</h1>
        </div>

        <!-- Input 1: Weather & Climate Chip -->
        <button
          type="button"
          @click="advancedOpen = true"
          class="flex min-h-[44px] items-center gap-2 rounded-full bg-[#17171E] px-3.5 text-xs font-medium text-white ring-1 ring-white/10 hover:ring-[#38BDF8]/50"
        >
          <BlurIconTransition :icon-key="stylist.weather?.weather_code ?? 0">
            <CloudRain
              v-if="(stylist.weather?.weather_code ?? 0) >= 51"
              class="h-4 w-4 text-[#38BDF8]"
            />
            <Sun
              v-else-if="(stylist.weather?.weather_code ?? 0) === 0"
              class="h-4 w-4 text-[#FF6D2E]"
            />
            <CloudSun v-else class="h-4 w-4 text-[#38BDF8]" />
          </BlurIconTransition>
          <span>{{ stylist.weather ? `${stylist.weather.temp_c}°C` : '--°C' }}</span>
          <span class="text-zinc-400">·</span>
          <span class="max-w-[92px] truncate text-zinc-300">
            {{ stylist.weather?.location_name ?? 'Zurich' }}
          </span>
        </button>
      </div>

      <!-- Input 2: Calm Occasion Chips -->
      <div class="flex flex-wrap gap-2">
        <button
          v-for="occ in quickOccasions"
          :key="occ"
          type="button"
          @click="selectOccasion(occ)"
          class="min-h-[40px] rounded-full px-3.5 text-xs font-medium transition-colors"
          :class="
            stylist.occasion === occ
              ? 'bg-white text-black'
              : 'bg-[#17171E] text-zinc-300 ring-1 ring-white/8 hover:text-white'
          "
        >
          {{ occ }}
        </button>
      </div>

      <!-- Locked Anchor Piece Pill (if routed from Stats or Wardrobe) -->
      <div
        v-if="stylist.anchorItem"
        class="flex items-center justify-between rounded-2xl bg-[#FF6D2E]/12 px-3.5 py-2.5 ring-1 ring-[#FF6D2E]/35"
      >
        <div class="flex items-center gap-2 text-xs text-white">
          <Lock class="h-3.5 w-3.5 text-[#FF6D2E]" />
          <span>Anchored: <strong>{{ stylist.anchorItem.name }}</strong></span>
        </div>
        <button
          type="button"
          @click="stylist.setAnchorItem(null)"
          class="rounded-full p-1 text-zinc-300 hover:text-white"
          aria-label="Clear anchor piece"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>

      <!-- Input 3: Generate + Advanced Context Trigger -->
      <div class="flex items-center gap-2.5">
        <button
          type="button"
          :disabled="stylist.isGenerating"
          @click="handleGenerate"
          class="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#FF6D2E] text-sm font-semibold text-black active:scale-[0.99] transition-transform disabled:opacity-60"
        >
          <Sparkles class="h-4 w-4" />
          <span>{{ stylist.isGenerating ? 'Curating Look...' : 'Generate Look' }}</span>
        </button>

        <button
          type="button"
          @click="advancedOpen = true"
          aria-label="Advanced weather and metal filters"
          class="flex h-12 w-12 items-center justify-center rounded-full bg-[#17171E] text-zinc-200 ring-1 ring-white/10 hover:ring-white/25"
        >
          <SlidersHorizontal class="h-4.5 w-4.5" />
        </button>
      </div>
    </div>

    <!-- Active Outfit Stage -->
    <OutfitStage />

    <AdvancedContextSheet :open="advancedOpen" @close="advancedOpen = false" />
  </section>
</template>
