<script setup lang="ts">
import { computed, ref } from 'vue';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { BarChart, HeatmapChart, LineChart } from 'echarts/charts';
import {
  CalendarComponent,
  GridComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components';
import VChart from 'vue-echarts';
import { Flame, Sparkles } from 'lucide-vue-next';
import type { AnalyticsRange } from '@atelier/shared';
import { useStylistStore } from '@/stores/stylist';
import { useWearLogsStore } from '@/stores/wearLogs';
import { useM3Motion } from '@/composables/useM3Motion';
import CpwDecayChart from './CpwDecayChart.vue';

use([
  CanvasRenderer,
  LineChart,
  HeatmapChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  VisualMapComponent,
  CalendarComponent,
]);

const emit = defineEmits<{
  (e: 'styleNeglected', itemId: string): void;
}>();

const wearLogs = useWearLogsStore();
const stylist = useStylistStore();
const { triggerHaptic } = useM3Motion();

const range = ref<AnalyticsRange>('30D');
const ranges: AnalyticsRange[] = ['30D', '6M', '1Y', 'ALL'];

// Animated radial ring geometry for 90-Day Closet Utilization %
const ringRadius = 26;
const ringCircumference = 2 * Math.PI * ringRadius;
const ringDashOffset = computed(
  () => ringCircumference * (1 - Math.min(100, wearLogs.kpis.utilization90dPct) / 100),
);

// 1. Wear, Formality & Climate Dual-Axis Spline
const trendOption = computed(() => {
  const pts = wearLogs.getTrendSeries(range.value);
  return {
    backgroundColor: 'transparent',
    grid: { top: 28, right: 42, bottom: 26, left: 36 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(14,14,18,0.92)',
      borderColor: 'rgba(255,255,255,0.12)',
      textStyle: { color: '#F5F5F7', fontSize: 12 },
    },
    xAxis: {
      type: 'category',
      data: pts.map((p) => p.date.slice(5)),
      axisLabel: { color: '#A1A1AA', fontSize: 10 },
      axisLine: { lineStyle: { color: 'rgba(255,255,255,0.1)' } },
    },
    yAxis: [
      {
        type: 'value',
        name: 'Formality',
        min: 0,
        max: 5,
        nameTextStyle: { color: '#A1A1AA', fontSize: 10 },
        axisLabel: { color: '#A1A1AA', fontSize: 10 },
        splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
      },
      {
        type: 'value',
        name: '°C',
        nameTextStyle: { color: '#38BDF8', fontSize: 10 },
        axisLabel: { color: '#38BDF8', fontSize: 10 },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: 'Avg Formality',
        type: 'line',
        smooth: 0.4,
        yAxisIndex: 0,
        data: pts.map((p) => p.avgFormality),
        lineStyle: { color: '#FF6D2E', width: 2.5 },
        itemStyle: { color: '#FF6D2E' },
      },
      {
        name: 'Temp (°C)',
        type: 'line',
        smooth: 0.4,
        yAxisIndex: 1,
        data: pts.map((p) => p.avgTempC),
        lineStyle: { color: '#38BDF8', width: 2, type: 'dashed' },
        itemStyle: { color: '#38BDF8' },
      },
    ],
  };
});

// 2. 52-Week Activity Heatmap
const heatmapOption = computed(() => {
  const data = wearLogs.heatmap52Weeks;
  const startDate = data[0]?.[0] ?? '2026-01-01';
  const endDate = data[data.length - 1]?.[0] ?? '2026-12-31';

  return {
    backgroundColor: 'transparent',
    tooltip: {
      position: 'top',
      backgroundColor: 'rgba(14,14,18,0.92)',
      borderColor: 'rgba(255,255,255,0.12)',
      textStyle: { color: '#F5F5F7', fontSize: 12 },
      formatter: (p: { value: [string, number] }) =>
        `${p.value[0]}: <strong>${p.value[1]} outfit${p.value[1] === 1 ? '' : 's'}</strong>`,
    },
    visualMap: {
      show: false,
      min: 0,
      max: 3,
      inRange: {
        color: ['#17171E', '#5C2612', '#B84A27', '#FF6D2E'],
      },
    },
    calendar: {
      top: 22,
      left: 24,
      right: 10,
      bottom: 8,
      cellSize: ['auto', 11],
      range: [startDate, endDate],
      itemStyle: {
        borderWidth: 2,
        borderColor: '#0E0E12',
      },
      splitLine: { show: false },
      yearLabel: { show: false },
      dayLabel: { color: '#71717A', fontSize: 9 },
      monthLabel: { color: '#A1A1AA', fontSize: 10 },
    },
    series: [
      {
        type: 'heatmap',
        coordinateSystem: 'calendar',
        data,
      },
    ],
  };
});

// 3. Category & Brand Horizontal Bar Split
const categoryBarOption = computed(() => {
  const rows = wearLogs.categoryWearSplit;
  return {
    backgroundColor: 'transparent',
    grid: { top: 8, right: 20, bottom: 16, left: 78 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: 'rgba(14,14,18,0.92)',
      borderColor: 'rgba(255,255,255,0.12)',
      textStyle: { color: '#F5F5F7', fontSize: 12 },
    },
    xAxis: {
      type: 'value',
      axisLabel: { color: '#A1A1AA', fontSize: 10 },
      splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
    },
    yAxis: {
      type: 'category',
      data: rows.map((r) => r.category),
      axisLabel: { color: '#D4D4D8', fontSize: 11 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      {
        type: 'bar',
        data: rows.map((r) => r.wears),
        barWidth: 12,
        itemStyle: {
          color: '#FF6D2E',
          borderRadius: [0, 6, 6, 0],
        },
      },
    ],
  };
});

const neglectedStaples = computed(() =>
  wearLogs.getNeglectedInSeasonStaples(stylist.weather?.season ?? 'autumn'),
);

function handleReviveClick(itemId: string) {
  triggerHaptic(12);
  emit('styleNeglected', itemId);
}
</script>

<template>
  <div class="space-y-4">
    <!-- KPI Hero Row -->
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div class="rounded-[24px] bg-[#0E0E12] border border-white/10 p-4">
        <span class="text-[11px] uppercase tracking-wider text-zinc-400">Total Outfits</span>
        <div class="mt-2 text-2xl font-semibold text-white">{{ wearLogs.kpis.totalOutfits }}</div>
        <p class="mt-1 text-[11px] text-zinc-500">Logged rotations</p>
      </div>

      <!-- 90-Day Closet Utilization Animated Radial Ring -->
      <div class="flex items-center justify-between rounded-[24px] bg-[#0E0E12] border border-white/10 p-4">
        <div>
          <span class="text-[11px] uppercase tracking-wider text-zinc-400">90D Usage</span>
          <div class="mt-1 text-2xl font-semibold text-white">
            {{ wearLogs.kpis.utilization90dPct }}%
          </div>
          <p class="text-[11px] text-zinc-500">
            {{ wearLogs.kpis.activeItems90d }}/{{ wearLogs.kpis.totalWardrobeItems }} active
          </p>
        </div>
        <svg class="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
          <circle
            cx="32"
            cy="32"
            :r="ringRadius"
            fill="none"
            stroke="#17171E"
            stroke-width="6"
          />
          <circle
            cx="32"
            cy="32"
            :r="ringRadius"
            fill="none"
            stroke="#FF6D2E"
            stroke-width="6"
            stroke-linecap="round"
            :stroke-dasharray="ringCircumference"
            :stroke-dashoffset="ringDashOffset"
            class="transition-[stroke-dashoffset] duration-700 ease-out"
          />
        </svg>
      </div>

      <div class="rounded-[24px] bg-[#0E0E12] border border-white/10 p-4">
        <span class="text-[11px] uppercase tracking-wider text-zinc-400">Avg CPW</span>
        <div class="mt-2 text-2xl font-semibold text-white">
          {{ wearLogs.kpis.averageCpw !== null ? `CHF ${wearLogs.kpis.averageCpw.toFixed(0)}` : '—' }}
        </div>
        <p class="mt-1 text-[11px] text-zinc-500">Cost per wear</p>
      </div>

      <div class="rounded-[24px] bg-[#0E0E12] border border-white/10 p-4">
        <span class="text-[11px] uppercase tracking-wider text-zinc-400">Streak</span>
        <div class="mt-2 flex items-center gap-1.5 text-2xl font-semibold text-white">
          <Flame class="h-5 w-5 text-[#FF6D2E]" />
          {{ wearLogs.kpis.loggingStreakDays }}d
        </div>
        <p class="mt-1 text-[11px] text-zinc-500">Consecutive days</p>
      </div>
    </div>

    <!-- Wear, Formality & Climate Dual-Axis Spline -->
    <div class="rounded-[24px] bg-[#0E0E12] border border-white/10 p-4 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-semibold text-white">Formality &amp; Climate Trend</h3>
          <p class="text-xs text-zinc-400">Average formality (1–5) vs. recorded temperature (°C)</p>
        </div>
        <div class="flex rounded-full bg-[#17171E] p-0.5">
          <button
            v-for="r in ranges"
            :key="r"
            type="button"
            @click="range = r; triggerHaptic(6)"
            class="rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors"
            :class="range === r ? 'bg-[#FF6D2E] text-black' : 'text-zinc-400 hover:text-white'"
          >
            {{ r }}
          </button>
        </div>
      </div>
      <div class="h-52 w-full">
        <VChart :option="trendOption" autoresize class="h-full w-full" />
      </div>
    </div>

    <!-- Cost-Per-Wear Decay Spline -->
    <CpwDecayChart />

    <!-- 52-Week Activity Heatmap -->
    <div class="rounded-[24px] bg-[#0E0E12] border border-white/10 p-4 space-y-2">
      <div>
        <h3 class="text-sm font-semibold text-white">52-Week Activity Heatmap</h3>
        <p class="text-xs text-zinc-400">Daily outfit logging density</p>
      </div>
      <div class="h-36 w-full">
        <VChart :option="heatmapOption" autoresize class="h-full w-full" />
      </div>
    </div>

    <!-- Category & Brand Split -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div class="rounded-[24px] bg-[#0E0E12] border border-white/10 p-4 space-y-2">
        <h3 class="text-sm font-semibold text-white">Category Wear Split</h3>
        <div class="h-52 w-full">
          <VChart :option="categoryBarOption" autoresize class="h-full w-full" />
        </div>
      </div>

      <div class="rounded-[24px] bg-[#0E0E12] border border-white/10 p-4 space-y-3">
        <h3 class="text-sm font-semibold text-white">Top Brands &amp; Hardware DNA</h3>

        <div class="space-y-2">
          <div
            v-for="b in wearLogs.brandWearSplit"
            :key="b.brand"
            class="flex items-center justify-between text-xs"
          >
            <span class="text-zinc-300">{{ b.brand }}</span>
            <span class="font-mono text-[#FF6D2E]">{{ b.wears }} wears</span>
          </div>
        </div>

        <div class="border-t border-white/8 pt-3 space-y-2">
          <div class="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Metal Tone DNA (Owned vs. Worn)
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div
              v-for="m in wearLogs.metalToneDna"
              :key="m.tone"
              class="rounded-xl bg-[#17171E] px-3 py-2 text-xs"
            >
              <div class="capitalize text-white">{{ m.tone.replace('_', ' ') }}</div>
              <div class="text-[11px] text-zinc-400">
                {{ m.owned }} owned · {{ m.worn }} worn
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Color DNA Split -->
    <div class="rounded-[24px] bg-[#0E0E12] border border-white/10 p-4 space-y-3">
      <div>
        <h3 class="text-sm font-semibold text-white">Color DNA (Owned vs. Worn)</h3>
        <p class="text-xs text-zinc-400">Dominant wardrobe color clusters</p>
      </div>
      <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <div
          v-for="c in wearLogs.colorDnaClusters"
          :key="c.hex"
          class="flex items-center gap-2.5 rounded-2xl bg-[#17171E] p-2.5"
        >
          <span
            class="h-7 w-7 shrink-0 rounded-full ring-1 ring-white/20"
            :style="{ backgroundColor: c.hex }"
          />
          <div class="min-w-0 text-xs">
            <div class="font-mono text-white">{{ c.hex }}</div>
            <div class="text-[11px] text-zinc-400">{{ c.owned }} owned · {{ c.worn }} wears</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Neglected In-Season Staple Revival -->
    <div class="rounded-[24px] bg-[#0E0E12] border border-white/10 p-4 space-y-3">
      <div>
        <h3 class="text-sm font-semibold text-white">Neglected In-Season Staples</h3>
        <p class="text-xs text-zinc-400">
          In-season pieces unworn for 60+ days — lock as anchor in Style Me
        </p>
      </div>

      <div v-if="neglectedStaples.length === 0" class="text-xs text-zinc-500">
        Every in-season staple has been worn within the last 60 days.
      </div>

      <div v-else class="space-y-2.5">
        <div
          v-for="entry in neglectedStaples.slice(0, 5)"
          :key="entry.item.id"
          class="flex items-center justify-between gap-3 rounded-2xl bg-[#17171E] p-3"
        >
          <div class="flex items-center gap-3 min-w-0">
            <img
              :src="entry.item.resolved_image_url"
              :alt="entry.item.name"
              class="h-11 w-11 shrink-0 rounded-xl bg-[#0E0E12] object-contain p-1"
            />
            <div class="min-w-0">
              <div class="truncate text-xs font-medium text-white">{{ entry.item.name }}</div>
              <div class="text-[11px] text-zinc-400">
                {{
                  entry.daysSinceWorn !== null
                    ? `${entry.daysSinceWorn} days since last wear`
                    : 'Never logged yet'
                }}
              </div>
            </div>
          </div>

          <button
            type="button"
            @click="handleReviveClick(entry.item.id)"
            class="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[#FF6D2E] px-3.5 text-xs font-semibold text-black"
          >
            <Sparkles class="h-3.5 w-3.5" />
            Style This Piece
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
