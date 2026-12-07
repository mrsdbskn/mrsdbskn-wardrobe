<script setup lang="ts">
import { ref } from 'vue';
import { Motion } from 'motion-v';
import { BarChart3, Bookmark, CalendarDays } from 'lucide-vue-next';
import { useM3Motion } from '@/composables/useM3Motion';
import { useStylistStore } from '@/stores/stylist';
import { useWardrobeStore } from '@/stores/wardrobe';
import CalendarView from './CalendarView.vue';
import StatsDashboard from './StatsDashboard.vue';

type InsightsTab = 'calendar' | 'stats' | 'lookbook';

const emit = defineEmits<{
  (e: 'styleNeglected', itemId: string): void;
}>();

const stylist = useStylistStore();
const wardrobe = useWardrobeStore();
const { spring, triggerHaptic } = useM3Motion();

const activeSubTab = ref<InsightsTab>('calendar');

const tabs: Array<{ id: InsightsTab; label: string; icon: typeof CalendarDays }> = [
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'lookbook', label: 'Lookbook', icon: Bookmark },
];

function switchSubTab(id: InsightsTab) {
  triggerHaptic(8);
  activeSubTab.value = id;
}
</script>

<template>
  <section class="space-y-4">
    <!-- Segmented M3 Header -->
    <div class="rounded-[28px] bg-[#0E0E12] border border-white/10 p-5 space-y-4">
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FF6D2E]">
          Wardrobe Intelligence
        </p>
        <h1 class="text-2xl font-semibold tracking-tight text-white">Insights</h1>
      </div>

      <div class="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#17171E] p-1">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          @click="switchSubTab(tab.id)"
          class="relative flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-colors"
          :class="activeSubTab === tab.id ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'"
        >
          <Motion
            v-if="activeSubTab === tab.id"
            layout-id="insights-subtab-pill"
            :transition="spring()"
            class="absolute inset-0 rounded-xl bg-[#0E0E12] ring-1 ring-white/12"
          />
          <span class="relative z-10 flex items-center gap-1.5">
            <component
              :is="tab.icon"
              class="h-4 w-4"
              :class="activeSubTab === tab.id ? 'text-[#FF6D2E]' : 'text-zinc-400'"
            />
            {{ tab.label }}
          </span>
        </button>
      </div>
    </div>

    <CalendarView v-if="activeSubTab === 'calendar'" />

    <StatsDashboard
      v-else-if="activeSubTab === 'stats'"
      @style-neglected="emit('styleNeglected', $event)"
    />

    <!-- Saved Lookbooks Tab -->
    <div v-else class="space-y-3">
      <div
        v-if="stylist.lookbooks.length === 0"
        class="rounded-[24px] bg-[#0E0E12] border border-white/10 p-8 text-center text-sm text-zinc-400"
      >
        No saved lookbooks yet. Save a generated look from Style Me to build your archive.
      </div>

      <article
        v-for="look in stylist.lookbooks"
        :key="look.id"
        class="rounded-[24px] bg-[#0E0E12] border border-white/10 p-4 space-y-3"
      >
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-sm font-semibold text-white">{{ look.title }}</h3>
            <p class="text-xs text-zinc-400">
              {{ look.occasion }}
              <span v-if="look.temp_c !== null"> · {{ look.temp_c }}°C</span>
            </p>
          </div>
          <span class="text-[11px] text-zinc-500">{{ look.created_at.slice(0, 10) }}</span>
        </div>

        <div class="flex gap-2 overflow-x-auto no-scrollbar">
          <div
            v-for="itemId in look.item_ids"
            :key="itemId"
            class="h-16 w-16 shrink-0 rounded-2xl bg-[#17171E] p-1.5"
          >
            <img
              v-if="wardrobe.itemById.get(itemId)"
              :src="wardrobe.itemById.get(itemId)?.resolved_image_url"
              :alt="wardrobe.itemById.get(itemId)?.name"
              class="h-full w-full object-contain"
            />
          </div>
        </div>

        <p v-if="look.rationale" class="text-xs leading-relaxed text-zinc-300">
          {{ look.rationale }}
        </p>
      </article>
    </div>
  </section>
</template>
