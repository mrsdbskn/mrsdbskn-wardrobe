<script setup lang="ts">
import { ref } from 'vue';
import { Motion } from 'motion-v';
import { MapPin, RefreshCw, SlidersHorizontal, X } from 'lucide-vue-next';
import { METAL_TONES, type MetalTone } from '@atelier/shared';
import { geocodeLocationInput } from '@/lib/maps';
import { useM3Motion } from '@/composables/useM3Motion';
import { useStylistStore } from '@/stores/stylist';

defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const stylist = useStylistStore();
const { spring, triggerHaptic } = useM3Motion();

const locationQuery = ref(stylist.weather?.location_name ?? 'Zurich, CH');
const isGeocoding = ref(false);
const geoStatus = ref('');

async function applyLocation() {
  if (!locationQuery.value.trim()) return;
  isGeocoding.value = true;
  geoStatus.value = '';
  try {
    const loc = await geocodeLocationInput(locationQuery.value);
    if (!loc) {
      geoStatus.value = 'Could not resolve location or Google Maps URL';
      return;
    }
    await stylist.refreshWeather(loc.latitude, loc.longitude, loc.label);
    geoStatus.value = `Synced weather for ${loc.label}`;
    triggerHaptic(10);
  } finally {
    isGeocoding.value = false;
  }
}

function selectMetal(tone: MetalTone | null) {
  triggerHaptic(8);
  stylist.preferredMetalTone = stylist.preferredMetalTone === tone ? null : tone;
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div class="stage-backdrop absolute inset-0" @click="emit('close')" />
      <Motion
        :initial="{ y: 36, opacity: 0 }"
        :animate="{ y: 0, opacity: 1 }"
        :transition="spring()"
        class="relative z-10 w-full max-w-lg rounded-t-[28px] sm:rounded-[28px] bg-[#0E0E12] border border-white/10 p-5 space-y-5 shadow-2xl"
      >
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <SlidersHorizontal class="h-4.5 w-4.5 text-[#38BDF8]" />
            <h3 class="text-base font-semibold text-white">Advanced Context</h3>
          </div>
          <button
            type="button"
            @click="emit('close')"
            class="flex h-10 w-10 items-center justify-center rounded-full bg-[#17171E] text-zinc-300"
          >
            <X class="h-4.5 w-4.5" />
          </button>
        </div>

        <!-- Location / Google Maps URL -->
        <div class="space-y-2">
          <label class="text-xs font-medium text-zinc-400">
            Destination City or Google Maps URL
          </label>
          <div class="flex gap-2">
            <div class="relative flex-1">
              <MapPin class="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#38BDF8]" />
              <input
                v-model="locationQuery"
                type="text"
                placeholder="Zurich, Milan, or paste Google Maps link..."
                class="w-full rounded-2xl bg-[#17171E] py-3 pl-10 pr-3 text-sm text-white ring-1 ring-white/10 focus:outline-none focus:ring-[#38BDF8]"
                @keydown.enter="applyLocation"
              />
            </div>
            <button
              type="button"
              :disabled="isGeocoding"
              @click="applyLocation"
              class="min-h-[48px] rounded-2xl bg-[#38BDF8]/15 px-4 text-xs font-semibold text-[#38BDF8] ring-1 ring-[#38BDF8]/30"
            >
              <RefreshCw v-if="isGeocoding" class="h-4 w-4 animate-spin" />
              <span v-else>Sync</span>
            </button>
          </div>
          <p v-if="geoStatus" class="text-xs text-[#38BDF8]">{{ geoStatus }}</p>
        </div>

        <!-- Metal Tone Harmony Filter -->
        <div class="space-y-2">
          <span class="text-xs font-medium text-zinc-400">Hardware &amp; Metal Tone Filter</span>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="tone in METAL_TONES.filter((t) => t !== 'none')"
              :key="tone"
              type="button"
              @click="selectMetal(tone)"
              class="min-h-[40px] rounded-full px-3.5 text-xs font-medium capitalize transition-colors"
              :class="
                stylist.preferredMetalTone === tone
                  ? 'bg-[#FF6D2E] text-black'
                  : 'bg-[#17171E] text-zinc-300 ring-1 ring-white/10'
              "
            >
              {{ tone.replace('_', ' ') }}
            </button>
          </div>
        </div>

        <!-- Target Formality -->
        <div class="space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="text-zinc-400">Target Formality</span>
            <span class="font-medium text-white">
              {{ stylist.targetFormality ? `${stylist.targetFormality} / 5` : 'Auto' }}
            </span>
          </div>
          <input
            :value="stylist.targetFormality ?? 3"
            type="range"
            min="1"
            max="5"
            class="w-full accent-[#FF6D2E]"
            @input="stylist.targetFormality = Number(($event.target as HTMLInputElement).value)"
          />
        </div>

        <!-- Revive Mode Toggle -->
        <div class="flex items-center justify-between rounded-2xl bg-[#17171E] p-3.5 ring-1 ring-white/8">
          <div>
            <div class="text-sm font-medium text-white">Revive Neglected Staples</div>
            <p class="text-xs text-zinc-400">Prioritize in-season pieces unworn for 60+ days</p>
          </div>
          <button
            type="button"
            @click="stylist.reviveMode = !stylist.reviveMode; triggerHaptic(10)"
            class="relative h-7 w-12 rounded-full transition-colors"
            :class="stylist.reviveMode ? 'bg-[#FF6D2E]' : 'bg-zinc-700'"
          >
            <span
              class="absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white transition-transform"
              :class="stylist.reviveMode ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>

        <button
          type="button"
          @click="emit('close')"
          class="min-h-[48px] w-full rounded-full bg-white text-sm font-semibold text-black"
        >
          Apply Context
        </button>
      </Motion>
    </div>
  </Teleport>
</template>
