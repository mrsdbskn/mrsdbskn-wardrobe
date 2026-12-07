<script setup lang="ts">
import { computed, ref } from 'vue';
import { Motion } from 'motion-v';
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';
import { useM3Motion } from '@/composables/useM3Motion';
import { useWardrobeStore } from '@/stores/wardrobe';
import { useWearLogsStore } from '@/stores/wearLogs';
import DayDetailSheet from './DayDetailSheet.vue';

const wardrobe = useWardrobeStore();
const wearLogs = useWearLogsStore();
const { spring, rubberbandElastic, triggerHaptic } = useM3Motion();

const currentMonth = ref(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
const selectedDate = ref<string | null>(null);

const monthLabel = computed(() =>
  currentMonth.value.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
);

const weekdayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface CalendarCell {
  iso: string;
  day: number;
  inMonth: boolean;
  heroImage: string | null;
  colorDots: string[];
  tempC: number | null;
  hasLog: boolean;
}

const cells = computed<CalendarCell[]>(() => {
  const year = currentMonth.value.getFullYear();
  const month = currentMonth.value.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const grid: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const dayNum = i - startOffset + 1;
    const d = new Date(year, month, dayNum);
    const inMonth = dayNum >= 1 && dayNum <= daysInMonth;
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const logs = wearLogs.logsByDate.get(iso) ?? [];
    const primary = logs[0];

    let heroImage: string | null = null;
    const colorDots: string[] = [];

    if (primary) {
      const pieces = primary.item_ids
        .map((id) => wardrobe.itemById.get(id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item));

      const hero =
        pieces.find((p) => p.category === 'outerwear') ||
        pieces.find((p) => p.category === 'top') ||
        pieces[0];

      heroImage = hero?.resolved_image_url ?? null;
      for (const p of pieces) {
        if (colorDots.length >= 4) break;
        if (!colorDots.includes(p.primary_hex)) {
          colorDots.push(p.primary_hex);
        }
      }
    }

    grid.push({
      iso,
      day: d.getDate(),
      inMonth,
      heroImage,
      colorDots,
      tempC: primary?.temp_c ?? null,
      hasLog: Boolean(primary),
    });
  }
  return grid;
});

function shiftMonth(delta: number) {
  triggerHaptic(8);
  currentMonth.value = new Date(
    currentMonth.value.getFullYear(),
    currentMonth.value.getMonth() + delta,
    1,
  );
}

function handleDragEnd(_event: unknown, info: { offset: { x: number } }) {
  if (info.offset.x < -65) {
    shiftMonth(1);
  } else if (info.offset.x > 65) {
    shiftMonth(-1);
  }
}

function openDay(iso: string) {
  triggerHaptic(10);
  selectedDate.value = iso;
}
</script>

<template>
  <div class="space-y-3">
    <!-- Month Bar -->
    <div class="flex items-center justify-between rounded-2xl bg-[#0E0E12] border border-white/10 px-4 py-3">
      <button
        type="button"
        @click="shiftMonth(-1)"
        aria-label="Previous month"
        class="flex h-10 w-10 items-center justify-center rounded-full bg-[#17171E] text-zinc-300 hover:text-white"
      >
        <ChevronLeft class="h-4.5 w-4.5" />
      </button>

      <div class="text-center">
        <h2 class="text-sm font-semibold text-white">{{ monthLabel }}</h2>
        <p class="text-[11px] text-zinc-400">Swipe horizontally to navigate</p>
      </div>

      <button
        type="button"
        @click="shiftMonth(1)"
        aria-label="Next month"
        class="flex h-10 w-10 items-center justify-center rounded-full bg-[#17171E] text-zinc-300 hover:text-white"
      >
        <ChevronRight class="h-4.5 w-4.5" />
      </button>
    </div>

    <!-- Weekday Headers -->
    <div class="grid grid-cols-7 gap-1.5 px-1 text-center text-[10px] font-medium uppercase tracking-wider text-zinc-500">
      <span v-for="w in weekdayLabels" :key="w">{{ w }}</span>
    </div>

    <!-- Rubberband Swipeable Month Grid -->
    <Motion
      drag="x"
      :drag-constraints="{ left: 0, right: 0 }"
      :drag-elastic="rubberbandElastic"
      @drag-end="handleDragEnd"
      class="grid grid-cols-7 gap-1.5 touch-pan-y"
    >
      <Motion
        v-for="cell in cells"
        :key="cell.iso"
        as="button"
        type="button"
        :layout-id="`day-card-${cell.iso}`"
        :transition="spring()"
        @click="openDay(cell.iso)"
        class="relative flex min-h-[76px] flex-col justify-between overflow-hidden rounded-2xl p-1.5 text-left transition-colors"
        :class="[
          cell.inMonth ? 'bg-[#0E0E12] border border-white/10' : 'bg-[#0E0E12]/30 border border-white/5 opacity-40',
          cell.hasLog ? 'ring-1 ring-[#FF6D2E]/40' : 'hover:border-white/20',
        ]"
      >
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-semibold" :class="cell.hasLog ? 'text-white' : 'text-zinc-400'">
            {{ cell.day }}
          </span>
          <span
            v-if="cell.tempC !== null"
            class="rounded bg-[#38BDF8]/15 px-1 text-[9px] font-medium text-[#38BDF8]"
          >
            {{ Math.round(cell.tempC) }}°
          </span>
        </div>

        <div v-if="cell.heroImage" class="my-0.5 flex h-8 items-center justify-center">
          <img
            :src="cell.heroImage"
            alt="Hero garment"
            class="max-h-full max-w-full object-contain"
          />
        </div>

        <div v-if="cell.colorDots.length > 0" class="flex items-center justify-center gap-0.5">
          <span
            v-for="hex in cell.colorDots"
            :key="hex"
            class="h-1.5 w-1.5 rounded-full ring-1 ring-white/25"
            :style="{ backgroundColor: hex }"
          />
        </div>
      </Motion>
    </Motion>

    <DayDetailSheet :date="selectedDate" @close="selectedDate = null" />
  </div>
</template>
