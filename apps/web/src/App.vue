<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { WashingMachine, X } from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth';
import { useWardrobeStore } from '@/stores/wardrobe';
import { useWearLogsStore } from '@/stores/wearLogs';
import { useStylistStore } from '@/stores/stylist';
import FloatingDock, { type NavTab } from '@/components/nav/FloatingDock.vue';
import CaptureDrawer, { type CaptureTab } from '@/components/capture/CaptureDrawer.vue';
import StyleMeView from '@/components/stylist/StyleMeView.vue';
import WardrobeView from '@/components/wardrobe/WardrobeView.vue';
import InsightsView from '@/components/insights/InsightsView.vue';

const auth = useAuthStore();
const wardrobe = useWardrobeStore();
const wearLogs = useWearLogsStore();
const stylist = useStylistStore();

const activeTab = ref<NavTab>('stylist');
const captureOpen = ref(false);
const captureInitialTab = ref<CaptureTab>('photo');
const captureInitialUrl = ref('');

function handleStylePiece(itemId: string) {
  stylist.setAnchorItem(itemId);
  activeTab.value = 'stylist';
  stylist.generateOutfit();
}

function openCaptureDefault() {
  captureInitialTab.value = 'photo';
  captureInitialUrl.value = '';
  captureOpen.value = true;
}

async function acceptLaundryNudge(itemId: string) {
  await wardrobe.toggleLaundry(itemId);
  wearLogs.dismissLaundryNudge(itemId);
}

onMounted(async () => {
  await auth.init();
  await wardrobe.fetchWardrobe();
  await wearLogs.fetchWearLogs();
  await stylist.fetchLookbooks();

  // PWA Web Share Target handoff: /?share_url=... or /?share_text=...
  const params = new URLSearchParams(window.location.search);
  const sharedUrl =
    params.get('share_url') ||
    params.get('share_text')?.match(/https?:\/\/\S+/)?.[0] ||
    '';

  if (sharedUrl) {
    captureInitialTab.value = 'link';
    captureInitialUrl.value = sharedUrl;
    captureOpen.value = true;
    const cleanUrl = window.location.pathname;
    window.history.replaceState({}, '', cleanUrl);
  }
});
</script>

<template>
  <div class="min-h-dvh bg-[#000000] text-[#F5F5F7]">
    <main class="mx-auto max-w-3xl px-4 pt-5 pb-32">
      <StyleMeView v-if="activeTab === 'stylist'" />
      <WardrobeView
        v-else-if="activeTab === 'wardrobe'"
        @style-piece="handleStylePiece"
      />
      <InsightsView
        v-else
        @style-neglected="handleStylePiece"
      />
    </main>

    <!-- Quiet Laundry Nudge Toast -->
    <div
      v-if="wearLogs.activeLaundryNudges.length > 0"
      class="fixed inset-x-0 bottom-24 z-40 mx-auto max-w-md px-4 space-y-2"
    >
      <div
        v-for="nudge in wearLogs.activeLaundryNudges"
        :key="nudge.itemId"
        class="glass-oled flex items-center justify-between gap-3 rounded-2xl px-4 py-3 shadow-xl"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <WashingMachine class="h-4.5 w-4.5 shrink-0 text-[#38BDF8]" />
          <div class="min-w-0 text-xs">
            <div class="truncate font-medium text-white">{{ nudge.itemName }}</div>
            <div class="text-zinc-400">
              {{ nudge.wearsSinceWash }} wears since wash — move to laundry?
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            @click="acceptLaundryNudge(nudge.itemId)"
            class="rounded-full bg-[#38BDF8] px-3 py-1.5 text-xs font-semibold text-black"
          >
            Wash
          </button>
          <button
            type="button"
            @click="wearLogs.dismissLaundryNudge(nudge.itemId)"
            class="p-1 text-zinc-400 hover:text-white"
            aria-label="Dismiss laundry nudge"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>

    <FloatingDock
      v-model:active-tab="activeTab"
      :capture-open="captureOpen"
      @open-capture="openCaptureDefault"
    />

    <CaptureDrawer
      :open="captureOpen"
      :initial-tab="captureInitialTab"
      :initial-url="captureInitialUrl"
      @close="captureOpen = false"
    />
  </div>
</template>
