<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { LineChart } from 'echarts/charts';
import { GridComponent, MarkPointComponent, TooltipComponent } from 'echarts/components';
import VChart from 'vue-echarts';
import { useWardrobeStore } from '@/stores/wardrobe';
import { useWearLogsStore } from '@/stores/wearLogs';

use([CanvasRenderer, LineChart, GridComponent, TooltipComponent, MarkPointComponent]);

const wardrobe = useWardrobeStore();
const wearLogs = useWearLogsStore();

const pricedItems = computed(() =>
  wardrobe.itemsWithStats
    .filter((i) => i.purchase_price !== null && i.purchase_price > 0)
    .sort((a, b) => b.total_wears - a.total_wears),
);

const selectedItemId = ref<string>('');

watch(
  pricedItems,
  (list) => {
    if (!selectedItemId.value && list.length > 0) {
      selectedItemId.value = list[0].id;
    }
  },
  { immediate: true },
);

const selectedItem = computed(() =>
  pricedItems.value.find((i) => i.id === selectedItemId.value) ?? null,
);

const decayPoints = computed(() =>
  selectedItemId.value ? wearLogs.getCpwDecaySeries(selectedItemId.value) : [],
);

const chartOption = computed(() => {
  const pts = decayPoints.value;
  const currency = selectedItem.value?.currency || 'CHF';

  const markPoints = pts
    .filter((p, idx) => idx === 0 || idx === pts.length - 1 || p.wearNumber % 5 === 0)
    .map((p) => ({
      name: `Wear #${p.wearNumber}`,
      coord: [p.wearNumber === 0 ? 'Init' : `#${p.wearNumber}`, p.cpw],
      value: `${p.cpw.toFixed(0)}`,
      itemStyle: { color: '#FF6D2E' },
      label: { color: '#000000', fontSize: 10, fontWeight: 600 },
    }));

  return {
    backgroundColor: 'transparent',
    grid: { top: 28, right: 16, bottom: 26, left: 46 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(14,14,18,0.92)',
      borderColor: 'rgba(255,255,255,0.12)',
      textStyle: { color: '#F5F5F7', fontSize: 12 },
      formatter: (params: Array<{ dataIndex: number }>) => {
        const idx = params[0]?.dataIndex ?? 0;
        const pt = pts[idx];
        if (!pt) return '';
        return `<div><strong>Wear #${pt.wearNumber}</strong> (${pt.date})<br/>CPW: <strong>${currency} ${pt.cpw.toFixed(2)}</strong></div>`;
      },
    },
    xAxis: {
      type: 'category',
      data: pts.map((p) => (p.wearNumber === 0 ? 'Init' : `#${p.wearNumber}`)),
      axisLine: { lineStyle: { color: 'rgba(255,255,255,0.1)' } },
      axisLabel: { color: '#A1A1AA', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: '#A1A1AA',
        fontSize: 11,
        formatter: `{value}`,
      },
      splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
    },
    series: [
      {
        name: 'CPW',
        type: 'line',
        smooth: 0.35,
        symbol: 'circle',
        symbolSize: 6,
        data: pts.map((p) => p.cpw),
        lineStyle: { color: '#FF6D2E', width: 2.5 },
        itemStyle: { color: '#FF6D2E' },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(255, 109, 46, 0.32)' },
              { offset: 1, color: 'rgba(255, 109, 46, 0.0)' },
            ],
          },
        },
        markPoint: {
          symbolSize: 34,
          data: markPoints,
        },
      },
    ],
  };
});
</script>

<template>
  <div class="rounded-[24px] bg-[#0E0E12] border border-white/10 p-4 space-y-3">
    <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h3 class="text-sm font-semibold text-white">Cost-Per-Wear Decay</h3>
        <p class="text-xs text-zinc-400">Purchase price amortized across cumulative wears</p>
      </div>

      <select
        v-model="selectedItemId"
        class="rounded-xl bg-[#17171E] px-3 py-2 text-xs text-white ring-1 ring-white/10 focus:outline-none focus:ring-[#FF6D2E]"
      >
        <option v-for="item in pricedItems" :key="item.id" :value="item.id">
          {{ item.name }} ({{ item.currency }} {{ item.purchase_price }})
        </option>
      </select>
    </div>

    <div class="h-52 w-full">
      <VChart :option="chartOption" autoresize class="h-full w-full" />
    </div>
  </div>
</template>
