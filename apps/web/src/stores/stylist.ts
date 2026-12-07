import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type {
  Lookbook,
  MetalTone,
  OutfitSuggestion,
  WardrobeCategory,
  WardrobeItemWithStats,
  WeatherSnapshot,
} from '@atelier/shared';
import { isApiConfigured, requestStyledOutfit } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { fetchOpenMeteoWeather } from '@/lib/weather';
import { useAuthStore } from './auth';
import { useWardrobeStore } from './wardrobe';
import { useWearLogsStore } from './wearLogs';

const HIGH_ROTATION_CATEGORIES = new Set<WardrobeCategory>(['outerwear', 'shoes', 'accessory']);

export const useStylistStore = defineStore('stylist', () => {
  const occasion = ref<string>('Smart Casual');
  const weather = ref<WeatherSnapshot | null>(null);
  const targetFormality = ref<number | null>(null);
  const preferredMetalTone = ref<MetalTone | null>(null);
  const extraNotes = ref<string>('');

  const reviveMode = ref<boolean>(false);
  const anchorItemId = ref<string | null>(null);

  const isGenerating = ref<boolean>(false);
  const activeOutfit = ref<OutfitSuggestion | null>(null);
  const lookbooks = ref<Lookbook[]>([]);
  const errorMessage = ref<string>('');

  const activeItems = computed<WardrobeItemWithStats[]>(() => {
    const wardrobe = useWardrobeStore();
    if (!activeOutfit.value) return [];
    return activeOutfit.value.item_ids
      .map((id) => wardrobe.itemById.get(id))
      .filter((item): item is WardrobeItemWithStats => Boolean(item));
  });

  const anchorItem = computed(() => {
    if (!anchorItemId.value) return null;
    return useWardrobeStore().itemById.get(anchorItemId.value) ?? null;
  });

  async function refreshWeather(lat?: number, lon?: number, locationName?: string) {
    const auth = useAuthStore();
    const latitude = lat ?? auth.profile.latitude ?? 47.3769;
    const longitude = lon ?? auth.profile.longitude ?? 8.5417;
    const label = locationName ?? auth.profile.location_name ?? 'Zurich, CH';
    weather.value = await fetchOpenMeteoWeather(latitude, longitude, label);
  }

  function setAnchorItem(itemId: string | null) {
    anchorItemId.value = itemId;
  }

  function buildLocalFallbackOutfit(): OutfitSuggestion {
    const wardrobe = useWardrobeStore();
    const wearLogs = useWearLogsStore();
    const recent5d = new Set(wearLogs.recentItemIdsLast5Days);
    const currentSeason = weather.value?.season ?? 'autumn';
    const neglected = wearLogs
      .getNeglectedInSeasonStaples(currentSeason)
      .map((entry) => entry.item);

    const available = wardrobe.itemsWithStats.filter((i) => !i.in_laundry);
    const selected: WardrobeItemWithStats[] = [];
    const usedCategories = new Set<WardrobeCategory>();

    const pick = (item: WardrobeItemWithStats | undefined) => {
      if (!item || selected.some((s) => s.id === item.id)) return;
      selected.push(item);
      usedCategories.add(item.category);
    };

    // 1. Anchor item
    if (anchorItemId.value) {
      pick(available.find((i) => i.id === anchorItemId.value));
    }

    // 2. Revive mode item
    let revivedId: string | null = null;
    if (reviveMode.value && neglected.length > 0) {
      const candidate = neglected.find((n) => !usedCategories.has(n.category)) ?? neglected[0];
      if (candidate) {
        pick(candidate);
        revivedId = candidate.id;
      }
    }

    // 3. Core slots with anti-repeat rule
    const tempC = weather.value?.temp_c ?? 12;
    const desiredSlots: WardrobeCategory[] = [
      ...(tempC <= 15 ? (['outerwear'] as WardrobeCategory[]) : []),
      'top',
      'bottom',
      'shoes',
      'watch',
      'accessory',
    ];

    for (const slot of desiredSlots) {
      if (usedCategories.has(slot)) continue;
      const candidates = available.filter((i) => i.category === slot);
      if (candidates.length === 0) continue;

      const fresh = candidates.filter(
        (i) => HIGH_ROTATION_CATEGORIES.has(slot) || !recent5d.has(i.id),
      );
      const pool = fresh.length > 0 ? fresh : candidates;

      // Prefer matching metal tone if selected
      const metalMatched = preferredMetalTone.value
        ? pool.filter((i) => i.metal_tone === preferredMetalTone.value || i.metal_tone === 'none')
        : pool;

      const finalPool = metalMatched.length > 0 ? metalMatched : pool;
      pick(finalPool[0]);
    }

    const avgFormality =
      selected.length > 0
        ? Math.round(selected.reduce((sum, i) => sum + i.formality, 0) / selected.length)
        : 3;

    const revivedItem = revivedId ? wardrobe.itemById.get(revivedId) : null;
    const anchorPiece = anchorItemId.value ? wardrobe.itemById.get(anchorItemId.value) : null;

    const rationaleParts = [
      `Tailored for ${occasion.value} at ${weather.value?.temp_c ?? 12}°C (${weather.value?.condition_label ?? 'Mild'}).`,
    ];
    if (anchorPiece) {
      rationaleParts.push(`Built around your locked ${anchorPiece.name}.`);
    }
    if (revivedItem) {
      rationaleParts.push(`Revived ${revivedItem.name} from your 60+ day unworn rotation.`);
    }
    rationaleParts.push('Fresh upper-body pieces selected via 5-day anti-repeat filtering.');

    return {
      title: `${occasion.value} — ${weather.value?.condition_label ?? 'Atelier'} Edit`,
      item_ids: selected.map((i) => i.id),
      rationale: rationaleParts.join(' '),
      color_harmony: 'Tonal OLED neutrals anchored by warm terracotta & indigo accents',
      metal_harmony: preferredMetalTone.value
        ? `Aligned to ${preferredMetalTone.value} hardware`
        : 'Cohesive brushed silver & titanium hardware',
      revived_item_id: revivedId,
      formality_score: avgFormality,
    };
  }

  async function generateOutfit() {
    const auth = useAuthStore();
    const wardrobe = useWardrobeStore();
    const wearLogs = useWearLogsStore();

    if (!weather.value) {
      await refreshWeather();
    }

    isGenerating.value = true;
    errorMessage.value = '';

    try {
      const currentSeason = weather.value?.season ?? 'autumn';
      const neglectedIds = wearLogs
        .getNeglectedInSeasonStaples(currentSeason)
        .map((n) => n.item.id);

      if (isApiConfigured && !auth.isDemoMode) {
        const res = await requestStyledOutfit({
          profile: auth.profile,
          wardrobeItems: wardrobe.items,
          context: {
            occasion: occasion.value,
            weather: weather.value,
            location_name: weather.value?.location_name ?? auth.profile.location_name,
            target_formality: targetFormality.value,
            preferred_metal_tone: preferredMetalTone.value,
            extra_notes: extraNotes.value || null,
          },
          wearContext: {
            recent_item_ids_last_5d: wearLogs.recentItemIdsLast5Days,
            neglected_in_season_ids: neglectedIds,
            revive_mode: reviveMode.value,
            anchor_item_id: anchorItemId.value,
          },
        });
        activeOutfit.value = res.outfit;
      } else {
        // Brief studio cadence delay for smooth mask reveal
        await new Promise((r) => setTimeout(r, 260));
        activeOutfit.value = buildLocalFallbackOutfit();
      }
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Stylist fallback active';
      activeOutfit.value = buildLocalFallbackOutfit();
    } finally {
      isGenerating.value = false;
    }
  }

  function swapOutfitItem(currentItemId: string) {
    if (!activeOutfit.value) return;
    const wardrobe = useWardrobeStore();
    const current = wardrobe.itemById.get(currentItemId);
    if (!current) return;

    const alternatives = wardrobe.itemsWithStats.filter(
      (i) => i.category === current.category && !i.in_laundry && i.id !== currentItemId,
    );
    if (alternatives.length === 0) return;

    const next = alternatives[Math.floor(Math.random() * alternatives.length)];
    activeOutfit.value = {
      ...activeOutfit.value,
      item_ids: activeOutfit.value.item_ids.map((id) => (id === currentItemId ? next.id : id)),
    };
  }

  async function fetchLookbooks() {
    const auth = useAuthStore();
    if (!supabase || auth.isDemoMode) return;
    const { data, error } = await supabase
      .from('lookbooks')
      .select('*')
      .eq('user_id', auth.userId)
      .order('created_at', { ascending: false });
    if (!error && data) {
      lookbooks.value = data as Lookbook[];
    }
  }

  async function saveCurrentToLookbook(): Promise<Lookbook | null> {
    if (!activeOutfit.value) return null;
    const auth = useAuthStore();

    const record: Lookbook = {
      id: crypto.randomUUID(),
      user_id: auth.userId,
      title: activeOutfit.value.title,
      occasion: occasion.value,
      rationale: activeOutfit.value.rationale,
      item_ids: [...activeOutfit.value.item_ids],
      weather_summary: weather.value?.condition_label ?? null,
      temp_c: weather.value?.temp_c ?? null,
      created_at: new Date().toISOString(),
    };

    if (supabase && !auth.isDemoMode) {
      const { data, error } = await supabase
        .from('lookbooks')
        .insert(record)
        .select('*')
        .single();
      if (error) throw error;
      lookbooks.value.unshift(data as Lookbook);
      return data as Lookbook;
    }

    lookbooks.value.unshift(record);
    return record;
  }

  return {
    occasion,
    weather,
    targetFormality,
    preferredMetalTone,
    extraNotes,
    reviveMode,
    anchorItemId,
    anchorItem,
    isGenerating,
    activeOutfit,
    activeItems,
    lookbooks,
    errorMessage,
    refreshWeather,
    setAnchorItem,
    generateOutfit,
    swapOutfitItem,
    fetchLookbooks,
    saveCurrentToLookbook,
  };
});
