import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import {
  METAL_TONES,
  WARDROBE_CATEGORIES,
  type AnalyticsKpis,
  type AnalyticsRange,
  type CpwDecayPoint,
  type LaundryNudge,
  type MetalTone,
  type NeglectedStaple,
  type SeasonTag,
  type TrendDataPoint,
  type WardrobeCategory,
  type WardrobeItemStats,
  type WearLog,
} from '@atelier/shared';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from './auth';
import { useWardrobeStore } from './wardrobe';

function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return formatIsoDate(d);
}

function daysBetween(dateA: string, dateB: string): number {
  const a = new Date(`${dateA}T00:00:00`).getTime();
  const b = new Date(`${dateB}T00:00:00`).getTime();
  return Math.round(Math.abs(a - b) / 86_400_000);
}

function buildDemoWearLogs(userId: string): WearLog[] {
  const sampleOutfits: Array<{
    daysAgo: number;
    occasion: string;
    temp: number;
    code: number;
    rating: number;
    notes: string;
    items: string[];
  }> = [
    {
      daysAgo: 1,
      occasion: 'Studio & Client Review',
      temp: 7.5,
      code: 2,
      rating: 5,
      notes: 'Clean wool overcoat + titanium watch combo.',
      items: [
        '11111111-1111-4111-8111-000000000001',
        '11111111-1111-4111-8111-000000000002',
        '11111111-1111-4111-8111-000000000006',
        '11111111-1111-4111-8111-000000000008',
        '11111111-1111-4111-8111-000000000010',
        '11111111-1111-4111-8111-000000000012',
      ],
    },
    {
      daysAgo: 2,
      occasion: 'Coffee & Errands',
      temp: 9.2,
      code: 1,
      rating: 4,
      notes: 'Terracotta tee popped under the wool coat.',
      items: [
        '11111111-1111-4111-8111-000000000001',
        '11111111-1111-4111-8111-000000000004',
        '11111111-1111-4111-8111-000000000005',
        '11111111-1111-4111-8111-000000000007',
        '11111111-1111-4111-8111-000000000011',
      ],
    },
    {
      daysAgo: 3,
      occasion: 'Gallery Evening',
      temp: 5.8,
      code: 61,
      rating: 5,
      notes: 'Rain-ready chelsea boots held up well.',
      items: [
        '11111111-1111-4111-8111-000000000001',
        '11111111-1111-4111-8111-000000000002',
        '11111111-1111-4111-8111-000000000006',
        '11111111-1111-4111-8111-000000000008',
        '11111111-1111-4111-8111-000000000011',
      ],
    },
    {
      daysAgo: 6,
      occasion: 'Creative Workday',
      temp: 10.4,
      code: 2,
      rating: 4,
      notes: 'Easy denim + Killshot rotation.',
      items: [
        '11111111-1111-4111-8111-000000000002',
        '11111111-1111-4111-8111-000000000005',
        '11111111-1111-4111-8111-000000000007',
        '11111111-1111-4111-8111-000000000010',
      ],
    },
    {
      daysAgo: 10,
      occasion: 'Dinner Downtown',
      temp: 6.1,
      code: 3,
      rating: 5,
      notes: 'Monochrome charcoal tailoring.',
      items: [
        '11111111-1111-4111-8111-000000000001',
        '11111111-1111-4111-8111-000000000002',
        '11111111-1111-4111-8111-000000000006',
        '11111111-1111-4111-8111-000000000008',
        '11111111-1111-4111-8111-000000000012',
      ],
    },
    {
      daysAgo: 15,
      occasion: 'Weekend Market',
      temp: 12.0,
      code: 0,
      rating: 4,
      notes: 'Crisp sunny autumn morning.',
      items: [
        '11111111-1111-4111-8111-000000000004',
        '11111111-1111-4111-8111-000000000005',
        '11111111-1111-4111-8111-000000000007',
        '11111111-1111-4111-8111-000000000010',
      ],
    },
    {
      daysAgo: 22,
      occasion: 'Architecture Walk',
      temp: 13.8,
      code: 1,
      rating: 5,
      notes: 'Balanced silver hardware.',
      items: [
        '11111111-1111-4111-8111-000000000001',
        '11111111-1111-4111-8111-000000000005',
        '11111111-1111-4111-8111-000000000007',
        '11111111-1111-4111-8111-000000000011',
        '11111111-1111-4111-8111-000000000012',
      ],
    },
    {
      daysAgo: 35,
      occasion: 'Autumn Travel',
      temp: 15.2,
      code: 2,
      rating: 4,
      notes: 'Comfortable airport uniform.',
      items: [
        '11111111-1111-4111-8111-000000000002',
        '11111111-1111-4111-8111-000000000005',
        '11111111-1111-4111-8111-000000000007',
        '11111111-1111-4111-8111-000000000010',
      ],
    },
    {
      daysAgo: 74,
      occasion: 'Late Summer Terrace',
      temp: 22.5,
      code: 0,
      rating: 5,
      notes: 'Last wear of the Bluemint linen shirt.',
      items: [
        '11111111-1111-4111-8111-000000000003',
        '11111111-1111-4111-8111-000000000005',
        '11111111-1111-4111-8111-000000000007',
        '11111111-1111-4111-8111-000000000011',
      ],
    },
  ];

  return sampleOutfits.map((entry, idx) => ({
    id: `22222222-2222-4222-8222-00000000000${idx + 1}`,
    user_id: userId,
    worn_date: daysAgoIso(entry.daysAgo),
    lookbook_id: null,
    occasion: entry.occasion,
    location_name: 'Zurich, CH',
    temp_c: entry.temp,
    weather_code: entry.code,
    item_ids: entry.items,
    rating: entry.rating,
    notes: entry.notes,
    created_at: new Date().toISOString(),
  }));
}

export const useWearLogsStore = defineStore('wearLogs', () => {
  const logs = ref<WearLog[]>([]);
  const isLoading = ref(false);
  const activeLaundryNudges = ref<LaundryNudge[]>([]);

  const logsByDate = computed(() => {
    const map = new Map<string, WearLog[]>();
    for (const log of logs.value) {
      const existing = map.get(log.worn_date) ?? [];
      existing.push(log);
      map.set(log.worn_date, existing);
    }
    return map;
  });

  function syncLocalWardrobeStats() {
    const wardrobe = useWardrobeStore();
    const auth = useAuthStore();
    const counts = new Map<string, number>();
    const lastWorn = new Map<string, string>();

    for (const log of logs.value) {
      for (const itemId of log.item_ids) {
        counts.set(itemId, (counts.get(itemId) ?? 0) + 1);
        const prev = lastWorn.get(itemId);
        if (!prev || log.worn_date > prev) {
          lastWorn.set(itemId, log.worn_date);
        }
      }
    }

    const nextStats: Record<string, WardrobeItemStats> = {};
    for (const item of wardrobe.items) {
      const wears = counts.get(item.id) ?? 0;
      const cpw =
        item.purchase_price !== null
          ? wears > 0
            ? Math.round((item.purchase_price / wears) * 100) / 100
            : item.purchase_price
          : null;
      nextStats[item.id] = {
        id: item.id,
        user_id: auth.userId,
        total_wears: wears,
        last_worn_date: lastWorn.get(item.id) ?? null,
        cost_per_wear: cpw,
      };
    }

    wardrobe.applyLocalStats(nextStats);
  }

  async function fetchWearLogs() {
    const auth = useAuthStore();
    isLoading.value = true;
    try {
      if (!supabase || auth.isDemoMode) {
        if (logs.value.length === 0) {
          logs.value = buildDemoWearLogs(auth.userId);
        }
        syncLocalWardrobeStats();
        return;
      }

      const { data, error } = await supabase
        .from('wear_logs')
        .select('*')
        .eq('user_id', auth.userId)
        .order('worn_date', { ascending: false });

      if (!error && data) {
        logs.value = data as WearLog[];
        syncLocalWardrobeStats();
      }
    } finally {
      isLoading.value = false;
    }
  }

  async function logOutfit(input: {
    worn_date?: string;
    item_ids: string[];
    occasion?: string | null;
    location_name?: string | null;
    temp_c?: number | null;
    weather_code?: number | null;
    rating?: number | null;
    notes?: string | null;
    lookbook_id?: string | null;
  }): Promise<{ log: WearLog; nudges: LaundryNudge[] }> {
    const auth = useAuthStore();
    const wardrobe = useWardrobeStore();

    const record: WearLog = {
      id: crypto.randomUUID(),
      user_id: auth.userId,
      worn_date: input.worn_date || formatIsoDate(new Date()),
      lookbook_id: input.lookbook_id ?? null,
      occasion: input.occasion ?? 'Daily Rotation',
      location_name: input.location_name ?? auth.profile.location_name ?? 'Zurich, CH',
      temp_c: input.temp_c ?? null,
      weather_code: input.weather_code ?? null,
      item_ids: Array.from(new Set(input.item_ids)),
      rating: input.rating ?? null,
      notes: input.notes ?? null,
      created_at: new Date().toISOString(),
    };

    if (supabase && !auth.isDemoMode) {
      const { data, error } = await supabase
        .from('wear_logs')
        .insert(record)
        .select('*')
        .single();
      if (error) throw error;
      logs.value.unshift(data as WearLog);
    } else {
      logs.value.unshift(record);
    }

    await wardrobe.incrementWearsSinceWash(record.item_ids);
    syncLocalWardrobeStats();

    // Laundry Nudge: tops after 2 wears, bottoms after 4 wears
    const nudges: LaundryNudge[] = [];
    for (const id of record.item_ids) {
      const item = wardrobe.items.find((i) => i.id === id);
      if (!item || item.in_laundry) continue;
      if (item.category === 'top' && item.wears_since_wash >= 2) {
        nudges.push({
          itemId: item.id,
          itemName: item.name,
          category: item.category,
          wearsSinceWash: item.wears_since_wash,
          threshold: 2,
        });
      } else if (item.category === 'bottom' && item.wears_since_wash >= 4) {
        nudges.push({
          itemId: item.id,
          itemName: item.name,
          category: item.category,
          wearsSinceWash: item.wears_since_wash,
          threshold: 4,
        });
      }
    }

    if (nudges.length > 0) {
      activeLaundryNudges.value = nudges;
    }

    return { log: record, nudges };
  }

  async function updateLogDetails(
    logId: string,
    patch: Partial<Pick<WearLog, 'rating' | 'notes' | 'occasion'>>,
  ) {
    const auth = useAuthStore();
    const target = logs.value.find((l) => l.id === logId);
    if (!target) return;
    Object.assign(target, patch);

    if (supabase && !auth.isDemoMode) {
      await supabase.from('wear_logs').update(patch).eq('id', logId);
    }
  }

  function dismissLaundryNudge(itemId: string) {
    activeLaundryNudges.value = activeLaundryNudges.value.filter((n) => n.itemId !== itemId);
  }

  // Closed-loop anti-repeat: items worn in the last 5 days
  const recentItemIdsLast5Days = computed<string[]>(() => {
    const cutoff = daysAgoIso(5);
    const set = new Set<string>();
    for (const log of logs.value) {
      if (log.worn_date >= cutoff) {
        for (const id of log.item_ids) set.add(id);
      }
    }
    return Array.from(set);
  });

  // Neglected in-season staples (unworn for 60+ days or never worn)
  function getNeglectedInSeasonStaples(
    currentSeason: Exclude<SeasonTag, 'all_season'>,
  ): NeglectedStaple[] {
    const wardrobe = useWardrobeStore();
    const today = formatIsoDate(new Date());
    const results: NeglectedStaple[] = [];

    for (const item of wardrobe.itemsWithStats) {
      if (item.in_laundry) continue;
      const inSeason =
        item.seasons.includes('all_season') || item.seasons.includes(currentSeason);
      if (!inSeason) continue;

      if (!item.last_worn_date) {
        results.push({ item, daysSinceWorn: null });
      } else {
        const diff = daysBetween(today, item.last_worn_date);
        if (diff >= 60) {
          results.push({ item, daysSinceWorn: diff });
        }
      }
    }

    return results.sort((a, b) => (b.daysSinceWorn ?? 9999) - (a.daysSinceWorn ?? 9999));
  }

  // KPI Hero Metrics
  const kpis = computed<AnalyticsKpis>(() => {
    const wardrobe = useWardrobeStore();
    const totalOutfits = logs.value.length;
    const totalWardrobeItems = wardrobe.itemsWithStats.length;

    const cutoff90 = daysAgoIso(90);
    const worn90Set = new Set<string>();
    for (const log of logs.value) {
      if (log.worn_date >= cutoff90) {
        for (const id of log.item_ids) worn90Set.add(id);
      }
    }
    const activeItems90d = worn90Set.size;
    const utilization90dPct =
      totalWardrobeItems > 0
        ? Math.round((activeItems90d / totalWardrobeItems) * 100)
        : 0;

    const cpwValues = wardrobe.itemsWithStats
      .map((i) => i.cost_per_wear)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const averageCpw =
      cpwValues.length > 0
        ? Math.round((cpwValues.reduce((a, b) => a + b, 0) / cpwValues.length) * 100) / 100
        : null;

    // Logging streak (consecutive days ending today or yesterday)
    const uniqueDates = Array.from(new Set(logs.value.map((l) => l.worn_date))).sort().reverse();
    let streak = 0;
    if (uniqueDates.length > 0) {
      const today = formatIsoDate(new Date());
      const yesterday = daysAgoIso(1);
      if (uniqueDates[0] === today || uniqueDates[0] === yesterday) {
        let cursor = new Date(`${uniqueDates[0]}T00:00:00`);
        const dateSet = new Set(uniqueDates);
        while (dateSet.has(formatIsoDate(cursor))) {
          streak += 1;
          cursor.setDate(cursor.getDate() - 1);
        }
      }
    }

    return {
      totalOutfits,
      utilization90dPct,
      activeItems90d,
      totalWardrobeItems,
      averageCpw,
      loggingStreakDays: streak,
    };
  });

  // Wear, Formality & Climate Trend Series
  function getTrendSeries(range: AnalyticsRange): TrendDataPoint[] {
    const wardrobe = useWardrobeStore();
    const cutoff =
      range === '30D'
        ? daysAgoIso(30)
        : range === '6M'
          ? daysAgoIso(180)
          : range === '1Y'
            ? daysAgoIso(365)
            : '1970-01-01';

    const grouped = new Map<string, { outfits: number; formalitySum: number; temps: number[] }>();

    for (const log of logs.value) {
      if (log.worn_date < cutoff) continue;
      const bucket = grouped.get(log.worn_date) ?? { outfits: 0, formalitySum: 0, temps: [] };
      bucket.outfits += 1;
      const itemFormalities = log.item_ids
        .map((id) => wardrobe.itemById.get(id)?.formality)
        .filter((f): f is number => typeof f === 'number');
      const avgForm =
        itemFormalities.length > 0
          ? itemFormalities.reduce((a, b) => a + b, 0) / itemFormalities.length
          : 3;
      bucket.formalitySum += avgForm;
      if (log.temp_c !== null) bucket.temps.push(log.temp_c);
      grouped.set(log.worn_date, bucket);
    }

    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, g]) => ({
        date,
        outfits: g.outfits,
        avgFormality: Math.round((g.formalitySum / g.outfits) * 10) / 10,
        avgTempC:
          g.temps.length > 0
            ? Math.round((g.temps.reduce((a, b) => a + b, 0) / g.temps.length) * 10) / 10
            : null,
      }));
  }

  // Cost-Per-Wear Decay Curve for a selected item
  function getCpwDecaySeries(itemId: string): CpwDecayPoint[] {
    const wardrobe = useWardrobeStore();
    const item = wardrobe.itemById.get(itemId);
    if (!item || !item.purchase_price) return [];

    const matchingDates = logs.value
      .filter((l) => l.item_ids.includes(itemId))
      .map((l) => l.worn_date)
      .sort();

    if (matchingDates.length === 0) {
      return [
        {
          wearNumber: 0,
          date: item.created_at.slice(0, 10),
          cpw: item.purchase_price,
        },
      ];
    }

    return matchingDates.map((date, idx) => {
      const wearNumber = idx + 1;
      return {
        wearNumber,
        date,
        cpw: Math.round((item.purchase_price! / wearNumber) * 100) / 100,
      };
    });
  }

  // 52-Week Activity Heatmap
  const heatmap52Weeks = computed<Array<[string, number]>>(() => {
    const counts = new Map<string, number>();
    for (const log of logs.value) {
      counts.set(log.worn_date, (counts.get(log.worn_date) ?? 0) + 1);
    }

    const result: Array<[string, number]> = [];
    const today = new Date();
    for (let i = 363; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = formatIsoDate(d);
      result.push([iso, counts.get(iso) ?? 0]);
    }
    return result;
  });

  // Category & Brand Split
  const categoryWearSplit = computed<Array<{ category: WardrobeCategory; wears: number }>>(() => {
    const wardrobe = useWardrobeStore();
    const map = new Map<WardrobeCategory, number>();
    for (const c of WARDROBE_CATEGORIES) map.set(c, 0);

    for (const log of logs.value) {
      for (const id of log.item_ids) {
        const item = wardrobe.itemById.get(id);
        if (item) {
          map.set(item.category, (map.get(item.category) ?? 0) + 1);
        }
      }
    }

    return WARDROBE_CATEGORIES.map((category) => ({
      category,
      wears: map.get(category) ?? 0,
    }));
  });

  const brandWearSplit = computed<Array<{ brand: string; wears: number }>>(() => {
    const wardrobe = useWardrobeStore();
    const map = new Map<string, number>();
    for (const log of logs.value) {
      for (const id of log.item_ids) {
        const brand = wardrobe.itemById.get(id)?.brand || 'Unbranded';
        map.set(brand, (map.get(brand) ?? 0) + 1);
      }
    }
    return Array.from(map.entries())
      .map(([brand, wears]) => ({ brand, wears }))
      .sort((a, b) => b.wears - a.wears)
      .slice(0, 6);
  });

  // Color & Metal Tone DNA (Owned vs. Worn)
  const metalToneDna = computed<Array<{ tone: Exclude<MetalTone, 'none'>; owned: number; worn: number }>>(() => {
    const wardrobe = useWardrobeStore();
    const tones = METAL_TONES.filter((t): t is Exclude<MetalTone, 'none'> => t !== 'none');
    const ownedMap = new Map<string, number>();
    const wornMap = new Map<string, number>();

    for (const item of wardrobe.itemsWithStats) {
      if (item.metal_tone !== 'none') {
        ownedMap.set(item.metal_tone, (ownedMap.get(item.metal_tone) ?? 0) + 1);
      }
    }
    for (const log of logs.value) {
      for (const id of log.item_ids) {
        const tone = wardrobe.itemById.get(id)?.metal_tone;
        if (tone && tone !== 'none') {
          wornMap.set(tone, (wornMap.get(tone) ?? 0) + 1);
        }
      }
    }

    return tones.map((tone) => ({
      tone,
      owned: ownedMap.get(tone) ?? 0,
      worn: wornMap.get(tone) ?? 0,
    }));
  });

  const colorDnaClusters = computed<Array<{ hex: string; owned: number; worn: number }>>(() => {
    const wardrobe = useWardrobeStore();
    const map = new Map<string, { owned: number; worn: number }>();

    for (const item of wardrobe.itemsWithStats) {
      const hex = item.primary_hex.toUpperCase();
      const entry = map.get(hex) ?? { owned: 0, worn: 0 };
      entry.owned += 1;
      entry.worn += item.total_wears;
      map.set(hex, entry);
    }

    return Array.from(map.entries())
      .map(([hex, counts]) => ({ hex, ...counts }))
      .sort((a, b) => b.worn + b.owned - (a.worn + a.owned))
      .slice(0, 6);
  });

  return {
    logs,
    logsByDate,
    isLoading,
    activeLaundryNudges,
    recentItemIdsLast5Days,
    kpis,
    heatmap52Weeks,
    categoryWearSplit,
    brandWearSplit,
    metalToneDna,
    colorDnaClusters,
    fetchWearLogs,
    logOutfit,
    updateLogDetails,
    dismissLaundryNudge,
    getNeglectedInSeasonStaples,
    getTrendSeries,
    getCpwDecaySeries,
  };
});
