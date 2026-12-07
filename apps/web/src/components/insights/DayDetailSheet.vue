<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Motion } from 'motion-v';
import { CloudSun, MapPin, Plus, Star, X } from 'lucide-vue-next';
import { useM3Motion } from '@/composables/useM3Motion';
import { useWardrobeStore } from '@/stores/wardrobe';
import { useWearLogsStore } from '@/stores/wearLogs';

const props = defineProps<{
  date: string | null;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const wardrobe = useWardrobeStore();
const wearLogs = useWearLogsStore();
const { spring, triggerHaptic } = useM3Motion();

const dayLogs = computed(() => (props.date ? wearLogs.logsByDate.get(props.date) ?? [] : []));
const primaryLog = computed(() => dayLogs.value[0] ?? null);

const notesDraft = ref('');
const quickSelectedIds = ref<string[]>([]);
const quickOccasion = ref('Daily Rotation');

watch(
  primaryLog,
  (log) => {
    notesDraft.value = log?.notes ?? '';
  },
  { immediate: true },
);

const wornItems = computed(() => {
  if (!primaryLog.value) return [];
  return primaryLog.value.item_ids
    .map((id) => wardrobe.itemById.get(id))
    .filter((i): i is NonNullable<typeof i> => Boolean(i));
});

async function setRating(stars: number) {
  if (!primaryLog.value) return;
  triggerHaptic(10);
  await wearLogs.updateLogDetails(primaryLog.value.id, { rating: stars });
}

async function saveNotes() {
  if (!primaryLog.value) return;
  await wearLogs.updateLogDetails(primaryLog.value.id, { notes: notesDraft.value });
}

function toggleQuickPiece(id: string) {
  triggerHaptic(6);
  if (quickSelectedIds.value.includes(id)) {
    quickSelectedIds.value = quickSelectedIds.value.filter((x) => x !== id);
  } else {
    quickSelectedIds.value = [...quickSelectedIds.value, id];
  }
}

async function submitQuickLog() {
  if (!props.date || quickSelectedIds.value.length === 0) return;
  triggerHaptic(12);
  await wearLogs.logOutfit({
    worn_date: props.date,
    item_ids: quickSelectedIds.value,
    occasion: quickOccasion.value,
  });
  quickSelectedIds.value = [];
}
</script>

<template>
  <Teleport to="body">
    <div v-if="date" class="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div class="stage-backdrop absolute inset-0" @click="emit('close')" />

      <Motion
        :layout-id="`day-card-${date}`"
        :transition="spring()"
        class="relative z-10 max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[#0E0E12] border border-white/10 p-5 space-y-4 shadow-2xl"
      >
        <div class="flex items-center justify-between">
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-wider text-[#FF6D2E]">
              Outfit Journal
            </p>
            <h3 class="text-lg font-semibold text-white">{{ date }}</h3>
          </div>
          <button
            type="button"
            @click="emit('close')"
            class="flex h-10 w-10 items-center justify-center rounded-full bg-[#17171E] text-zinc-300"
          >
            <X class="h-4.5 w-4.5" />
          </button>
        </div>

        <!-- Logged Day Breakdown -->
        <template v-if="primaryLog">
          <div class="flex flex-wrap items-center gap-2 text-xs text-zinc-300">
            <span v-if="primaryLog.occasion" class="rounded-full bg-[#17171E] px-3 py-1">
              {{ primaryLog.occasion }}
            </span>
            <span
              v-if="primaryLog.temp_c !== null"
              class="inline-flex items-center gap-1 rounded-full bg-[#38BDF8]/15 px-3 py-1 text-[#38BDF8]"
            >
              <CloudSun class="h-3.5 w-3.5" />
              {{ primaryLog.temp_c }}°C
            </span>
            <span
              v-if="primaryLog.location_name"
              class="inline-flex items-center gap-1 rounded-full bg-[#17171E] px-3 py-1"
            >
              <MapPin class="h-3.5 w-3.5 text-zinc-400" />
              {{ primaryLog.location_name }}
            </span>
          </div>

          <!-- 1-5 Star Rating -->
          <div class="flex items-center justify-between rounded-2xl bg-[#17171E] px-4 py-3">
            <span class="text-xs font-medium text-zinc-300">Outfit Rating</span>
            <div class="flex gap-1.5">
              <button
                v-for="n in 5"
                :key="n"
                type="button"
                @click="setRating(n)"
                class="p-1"
              >
                <Star
                  class="h-5 w-5 transition-colors"
                  :class="
                    (primaryLog.rating ?? 0) >= n
                      ? 'fill-[#FF6D2E] text-[#FF6D2E]'
                      : 'text-zinc-600'
                  "
                />
              </button>
            </div>
          </div>

          <!-- Worn Pieces Grid -->
          <div class="grid grid-cols-3 gap-2.5">
            <div
              v-for="item in wornItems"
              :key="item.id"
              class="rounded-2xl bg-[#17171E] p-2.5 text-center ring-1 ring-white/8"
            >
              <img
                :src="item.resolved_image_url"
                :alt="item.name"
                class="mx-auto h-16 w-16 object-contain"
              />
              <div class="mt-1.5 truncate text-[11px] font-medium text-white">{{ item.name }}</div>
              <div class="text-[10px] text-zinc-400 capitalize">{{ item.category }}</div>
            </div>
          </div>

          <!-- Notes -->
          <div class="space-y-1.5">
            <label class="text-xs text-zinc-400">Notes</label>
            <textarea
              v-model="notesDraft"
              rows="2"
              placeholder="How did the layering feel?"
              class="w-full rounded-2xl bg-[#17171E] p-3 text-xs text-white ring-1 ring-white/10 focus:outline-none focus:ring-[#FF6D2E]"
              @blur="saveNotes"
            />
          </div>
        </template>

        <!-- Empty Day Quick-Log -->
        <template v-else>
          <div class="space-y-3">
            <p class="text-xs text-zinc-400">
              No outfit logged for this date. Select pieces to quick-log:
            </p>
            <input
              v-model="quickOccasion"
              type="text"
              placeholder="Occasion (e.g. Studio Work)"
              class="w-full rounded-xl bg-[#17171E] px-3.5 py-2.5 text-xs text-white ring-1 ring-white/10"
            />
            <div class="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto pr-1">
              <button
                v-for="item in wardrobe.itemsWithStats"
                :key="item.id"
                type="button"
                @click="toggleQuickPiece(item.id)"
                class="flex items-center gap-2 rounded-xl p-2 text-left text-xs transition-colors"
                :class="
                  quickSelectedIds.includes(item.id)
                    ? 'bg-[#FF6D2E]/20 text-white ring-1 ring-[#FF6D2E]'
                    : 'bg-[#17171E] text-zinc-300 ring-1 ring-white/8'
                "
              >
                <span
                  class="h-3 w-3 shrink-0 rounded-full"
                  :style="{ backgroundColor: item.primary_hex }"
                />
                <span class="truncate">{{ item.name }}</span>
              </button>
            </div>
            <button
              type="button"
              :disabled="quickSelectedIds.length === 0"
              @click="submitQuickLog"
              class="flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-full bg-[#FF6D2E] text-sm font-semibold text-black disabled:opacity-40"
            >
              <Plus class="h-4 w-4" />
              Log {{ quickSelectedIds.length }} Pieces
            </button>
          </div>
        </template>
      </Motion>
    </div>
  </Teleport>
</template>
