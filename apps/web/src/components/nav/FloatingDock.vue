<script setup lang="ts">
import { Motion } from 'motion-v';
import { BarChart3, Plus, Shirt, Sparkles } from 'lucide-vue-next';
import { useM3Motion } from '@/composables/useM3Motion';
import BlurIconTransition from '@/components/common/BlurIconTransition.vue';

export type NavTab = 'stylist' | 'wardrobe' | 'insights';

defineProps<{
  activeTab: NavTab;
  captureOpen: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:activeTab', tab: NavTab): void;
  (e: 'openCapture'): void;
}>();

const { spring, triggerHaptic } = useM3Motion();

const navItems: Array<{ id: NavTab; label: string; icon: typeof Sparkles }> = [
  { id: 'stylist', label: 'Style Me', icon: Sparkles },
  { id: 'wardrobe', label: 'Wardrobe', icon: Shirt },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
];

function selectTab(tab: NavTab) {
  triggerHaptic(8);
  emit('update:activeTab', tab);
}

function handleOpenCapture() {
  triggerHaptic(12);
  emit('openCapture');
}
</script>

<template>
  <nav
    aria-label="Primary navigation"
    class="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,var(--safe-bottom))] pointer-events-none"
  >
    <div class="glass-oled pointer-events-auto flex items-center gap-1.5 rounded-full p-2 shadow-2xl shadow-black/80">
      <button
        v-for="item in navItems"
        :key="item.id"
        type="button"
        @click="selectTab(item.id)"
        class="relative flex min-h-[48px] min-w-[82px] flex-col items-center justify-center rounded-full px-3.5 text-xs font-medium transition-colors"
        :class="activeTab === item.id ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'"
      >
        <Motion
          v-if="activeTab === item.id"
          layout-id="dock-active-pill"
          :transition="spring()"
          class="absolute inset-0 rounded-full bg-[#17171E] ring-1 ring-white/10"
        />
        <span class="relative z-10 flex flex-col items-center gap-0.5">
          <BlurIconTransition :icon-key="`${item.id}-${activeTab === item.id}`">
            <component
              :is="item.icon"
              class="h-4.5 w-4.5"
              :class="activeTab === item.id ? 'text-[#FF6D2E]' : 'text-zinc-400'"
            />
          </BlurIconTransition>
          <span class="text-[11px] tracking-tight">{{ item.label }}</span>
        </span>
      </button>

      <div class="mx-0.5 h-7 w-px bg-white/10" />

      <Motion
        v-if="!captureOpen"
        as="button"
        type="button"
        layout-id="capture-morph"
        :transition="spring()"
        @click="handleOpenCapture"
        aria-label="Add piece to wardrobe"
        class="flex h-12 w-12 items-center justify-center rounded-full bg-[#FF6D2E] text-black shadow-lg shadow-[#FF6D2E]/30 active:scale-95 transition-transform"
      >
        <Plus class="h-5.5 w-5.5 stroke-[2.5]" />
      </Motion>
      <div v-else class="h-12 w-12" />
    </div>
  </nav>
</template>
