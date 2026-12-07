<script setup lang="ts">
import { computed, ref } from 'vue';
import { Search } from 'lucide-vue-next';
import { useWardrobeStore } from '@/stores/wardrobe';
import CategoryRail from './CategoryRail.vue';
import WardrobeCard from './WardrobeCard.vue';

const emit = defineEmits<{
  (e: 'stylePiece', itemId: string): void;
}>();

const wardrobe = useWardrobeStore();
const searchQuery = ref('');

const visibleItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return wardrobe.filteredItems;
  return wardrobe.filteredItems.filter(
    (item) =>
      item.name.toLowerCase().includes(q) ||
      (item.brand?.toLowerCase().includes(q) ?? false) ||
      (item.sku_code?.toLowerCase().includes(q) ?? false),
  );
});
</script>

<template>
  <section class="space-y-4">
    <div class="rounded-[28px] bg-[#0E0E12] border border-white/10 p-5 space-y-4">
      <div class="flex items-end justify-between">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FF6D2E]">
            Digital Archive
          </p>
          <h1 class="text-2xl font-semibold tracking-tight text-white">Wardrobe</h1>
        </div>
        <span class="rounded-full bg-[#17171E] px-3 py-1 text-xs text-zinc-300">
          {{ wardrobe.itemsWithStats.length }} pieces
        </span>
      </div>

      <div class="relative">
        <Search class="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-500" />
        <input
          v-model="searchQuery"
          type="search"
          placeholder="Search by name, brand, or SKU..."
          class="w-full rounded-2xl bg-[#17171E] py-3 pl-10 pr-4 text-sm text-white placeholder-zinc-500 ring-1 ring-white/8 focus:outline-none focus:ring-[#FF6D2E]"
        />
      </div>

      <CategoryRail v-model="wardrobe.selectedCategory" />
    </div>

    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <WardrobeCard
        v-for="item in visibleItems"
        :key="item.id"
        :item="item"
        @toggle-laundry="wardrobe.toggleLaundry"
        @style-piece="emit('stylePiece', $event)"
      />
    </div>
  </section>
</template>
