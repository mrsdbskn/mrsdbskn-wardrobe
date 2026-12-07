import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import {
  METAL_TONES,
  WARDROBE_CATEGORIES,
  type AnalyzedItemMetadata,
  type CurrencyCode,
  type MetalTone,
  type WardrobeCategory,
  type WardrobeItem,
  type WardrobeItemStats,
  type WardrobeItemWithStats,
} from '@atelier/shared';
import { resolveWardrobeImageUrl, supabase, uploadWardrobeBlob } from '@/lib/supabase';
import { useAuthStore } from './auth';

function createGarmentSvgDataUrl(
  label: string,
  primaryHex: string,
  secondaryHex: string | null,
  category: WardrobeCategory,
): string {
  const accent = secondaryHex || '#38BDF8';
  const silhouettes: Record<WardrobeCategory, string> = {
    outerwear: 'M32 24 L46 18 L54 24 L62 18 L76 24 L84 64 L72 68 L68 42 L68 86 L40 86 L40 42 L36 68 L24 64 Z',
    top: 'M34 26 L46 20 L62 20 L74 26 L82 44 L70 48 L66 36 L66 84 L42 84 L42 36 L38 48 L26 44 Z',
    bottom: 'M38 22 L70 22 L74 86 L58 86 L54 46 L50 86 L34 86 Z',
    shoes: 'M24 64 C28 52 44 50 56 56 L78 62 C84 64 86 72 80 76 L24 76 Z',
    hat: 'M30 56 C30 36 42 28 54 28 C66 28 78 36 78 56 L86 62 L22 62 Z',
    watch: 'M46 18 L62 18 L64 36 C70 42 70 62 64 68 L62 88 L46 88 L44 68 C38 62 38 42 44 36 Z',
    jewelry: 'M34 52 C34 38 44 28 54 28 C64 28 74 38 74 52 C74 66 64 76 54 76 C44 76 34 66 34 52 Z',
    accessory: 'M22 46 L86 46 L86 60 L22 60 Z',
  };

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">
    <defs>
      <radialGradient id="g" cx="50%" cy="35%" r="65%">
        <stop offset="0%" stop-color="${primaryHex}" stop-opacity="1"/>
        <stop offset="100%" stop-color="#0E0E12" stop-opacity="0.95"/>
      </radialGradient>
    </defs>
    <path d="${silhouettes[category]}" fill="url(#g)" stroke="${accent}" stroke-opacity="0.55" stroke-width="2.2" stroke-linejoin="round"/>
    <text x="54" y="99" text-anchor="middle" fill="#A1A1AA" font-family="system-ui,sans-serif" font-size="8.5" letter-spacing="0.06em">${label.slice(0, 14).toUpperCase()}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function buildDemoSeed(userId: string): WardrobeItem[] {
  const now = new Date().toISOString();
  const raw: Array<Omit<WardrobeItem, 'user_id' | 'image_path' | 'cutout_path' | 'created_at'>> = [
    {
      id: '11111111-1111-4111-8111-000000000001',
      name: 'Diesel J-Glory Wool Overcoat',
      category: 'outerwear',
      subcategory: 'overcoat',
      primary_hex: '#1C1E24',
      secondary_hex: '#3A3E4A',
      material: 'Brushed Wool Blend',
      care_composition: '78% Virgin Wool, 22% Polyamide',
      formality: 4,
      seasons: ['autumn', 'winter'],
      weather_tags: ['cold', 'wind', 'layering'],
      metal_tone: 'black',
      in_laundry: false,
      wears_since_wash: 3,
      notes: 'Structured shoulder, tailored drape.',
      brand: 'Diesel',
      sku_code: 'X08516 PR666 T8013',
      purchase_price: 540,
      currency: 'CHF',
      source_url: 'https://shop.diesel.com',
    },
    {
      id: '11111111-1111-4111-8111-000000000002',
      name: 'Uniqlo U Heavyweight Merino Crew',
      category: 'top',
      subcategory: 'knitwear',
      primary_hex: '#2D333B',
      secondary_hex: '#4A5568',
      material: 'Extra Fine Merino Wool',
      care_composition: '100% Merino Wool',
      formality: 3,
      seasons: ['autumn', 'winter', 'spring'],
      weather_tags: ['cool', 'layering'],
      metal_tone: 'none',
      in_laundry: false,
      wears_since_wash: 1,
      notes: 'Core daily layering knit.',
      brand: 'Uniqlo',
      sku_code: '469412',
      purchase_price: 59.9,
      currency: 'CHF',
      source_url: 'https://www.uniqlo.com',
    },
    {
      id: '11111111-1111-4111-8111-000000000003',
      name: 'Bluemint Linen Camp Collar Shirt',
      category: 'top',
      subcategory: 'shirt',
      primary_hex: '#D8CFC2',
      secondary_hex: '#B0A392',
      material: 'Belgian Linen',
      care_composition: '100% Linen',
      formality: 3,
      seasons: ['spring', 'summer', 'all_season'],
      weather_tags: ['warm', 'breathable'],
      metal_tone: 'none',
      in_laundry: false,
      wears_since_wash: 0,
      notes: 'Relaxed resort tailoring.',
      brand: 'Bluemint',
      sku_code: 'BM-2408-SND',
      purchase_price: 165,
      currency: 'CHF',
      source_url: 'https://www.bluemint.com',
    },
    {
      id: '11111111-1111-4111-8111-000000000004',
      name: 'Uniqlo Supima Terracotta Tee',
      category: 'top',
      subcategory: 't-shirt',
      primary_hex: '#B84A27',
      secondary_hex: '#FF6D2E',
      material: 'Supima Cotton',
      care_composition: '100% Cotton',
      formality: 2,
      seasons: ['all_season'],
      weather_tags: ['mild', 'layering'],
      metal_tone: 'none',
      in_laundry: false,
      wears_since_wash: 0,
      notes: 'Warm accent base layer.',
      brand: 'Uniqlo',
      sku_code: '465185',
      purchase_price: 24.9,
      currency: 'CHF',
      source_url: 'https://www.uniqlo.com',
    },
    {
      id: '11111111-1111-4111-8111-000000000005',
      name: "Levi's 505 Selvedge Indigo",
      category: 'bottom',
      subcategory: 'denim',
      primary_hex: '#1E2F47',
      secondary_hex: '#36527A',
      material: 'Selvedge Denim',
      care_composition: '99% Cotton, 1% Elastane',
      formality: 2,
      seasons: ['all_season'],
      weather_tags: ['cool', 'mild'],
      metal_tone: 'silver',
      in_laundry: false,
      wears_since_wash: 2,
      notes: 'Straight-leg indigo workhorse.',
      brand: "Levi's",
      sku_code: '00505-4886',
      purchase_price: 139,
      currency: 'CHF',
      source_url: 'https://www.levi.com',
    },
    {
      id: '11111111-1111-4111-8111-000000000006',
      name: 'Tailored Charcoal Pleated Trouser',
      category: 'bottom',
      subcategory: 'trousers',
      primary_hex: '#26282E',
      secondary_hex: '#464A54',
      material: 'Tropical Wool',
      care_composition: '96% Wool, 4% Elastane',
      formality: 4,
      seasons: ['autumn', 'winter', 'spring'],
      weather_tags: ['cool', 'mild'],
      metal_tone: 'none',
      in_laundry: false,
      wears_since_wash: 1,
      notes: 'Crisp single pleat for gallery & dinner.',
      brand: 'Uniqlo',
      sku_code: '463890',
      purchase_price: 89.9,
      currency: 'CHF',
      source_url: 'https://www.uniqlo.com',
    },
    {
      id: '11111111-1111-4111-8111-000000000007',
      name: 'Nike Killshot 2 Leather',
      category: 'shoes',
      subcategory: 'sneakers',
      primary_hex: '#E6E4DE',
      secondary_hex: '#8C6239',
      material: 'Full-Grain Leather & Suede',
      care_composition: 'Leather Upper, Gum Rubber Sole',
      formality: 2,
      seasons: ['all_season'],
      weather_tags: ['dry', 'mild'],
      metal_tone: 'none',
      in_laundry: false,
      wears_since_wash: 0,
      notes: 'Low-profile gum sole sneaker.',
      brand: 'Nike',
      sku_code: '432997-107',
      purchase_price: 115,
      currency: 'CHF',
      source_url: 'https://www.nike.com',
    },
    {
      id: '11111111-1111-4111-8111-000000000008',
      name: 'Obsidian Chelsea Lug Boot',
      category: 'shoes',
      subcategory: 'boots',
      primary_hex: '#141418',
      secondary_hex: '#2F313A',
      material: 'Weatherproof Calfskin',
      care_composition: '100% Calf Leather',
      formality: 4,
      seasons: ['autumn', 'winter'],
      weather_tags: ['rain', 'cold', 'snow'],
      metal_tone: 'black',
      in_laundry: false,
      wears_since_wash: 0,
      notes: 'Storm-welted winter staple.',
      brand: 'Diesel',
      sku_code: 'Y03142 P5584 T8013',
      purchase_price: 320,
      currency: 'CHF',
      source_url: 'https://shop.diesel.com',
    },
    {
      id: '11111111-1111-4111-8111-000000000009',
      name: 'Cashmere Ribbed Beanie',
      category: 'hat',
      subcategory: 'beanie',
      primary_hex: '#3D3B38',
      secondary_hex: '#6B6760',
      material: 'Cashmere',
      care_composition: '100% Cashmere',
      formality: 2,
      seasons: ['autumn', 'winter'],
      weather_tags: ['cold', 'wind'],
      metal_tone: 'none',
      in_laundry: false,
      wears_since_wash: 0,
      notes: 'Neglected winter staple ready for revival.',
      brand: 'Uniqlo',
      sku_code: '461002',
      purchase_price: 49.9,
      currency: 'CHF',
      source_url: null,
    },
    {
      id: '11111111-1111-4111-8111-000000000010',
      name: 'Brushed Titanium Field Watch',
      category: 'watch',
      subcategory: 'field-watch',
      primary_hex: '#71767E',
      secondary_hex: '#17171E',
      material: 'Grade 5 Titanium',
      care_composition: 'Titanium Case, FKM Strap',
      formality: 4,
      seasons: ['all_season'],
      weather_tags: ['all'],
      metal_tone: 'titanium',
      in_laundry: false,
      wears_since_wash: 0,
      notes: 'Matte anthracite dial.',
      brand: 'Atelier Horology',
      sku_code: 'AH-TI-38',
      purchase_price: 680,
      currency: 'CHF',
      source_url: null,
    },
    {
      id: '11111111-1111-4111-8111-000000000011',
      name: 'Nove25 Sterling Signet Ring',
      category: 'jewelry',
      subcategory: 'ring',
      primary_hex: '#C8CDD4',
      secondary_hex: '#8C949E',
      material: '925 Sterling Silver',
      care_composition: '925 Burnished Sterling Silver',
      formality: 3,
      seasons: ['all_season'],
      weather_tags: ['all'],
      metal_tone: 'silver',
      in_laundry: false,
      wears_since_wash: 0,
      notes: 'Hand-burnished Milanese silver.',
      brand: 'Nove25',
      sku_code: 'N25-SIG-925',
      purchase_price: 190,
      currency: 'CHF',
      source_url: 'https://www.nove25.net',
    },
    {
      id: '11111111-1111-4111-8111-000000000012',
      name: 'Brushed Silver Buckle Belt',
      category: 'accessory',
      subcategory: 'belt',
      primary_hex: '#1A1A1E',
      secondary_hex: '#C8CDD4',
      material: 'Saddle Leather',
      care_composition: '100% Vegetable-Tanned Leather',
      formality: 4,
      seasons: ['all_season'],
      weather_tags: ['all'],
      metal_tone: 'silver',
      in_laundry: false,
      wears_since_wash: 0,
      notes: 'Pairs seamlessly with silver/titanium hardware.',
      brand: 'Diesel',
      sku_code: 'X08516-BLT-01',
      purchase_price: 95,
      currency: 'CHF',
      source_url: 'https://shop.diesel.com',
    },
  ];

  return raw.map((item) => {
    const svgUrl = createGarmentSvgDataUrl(
      item.brand || item.name,
      item.primary_hex,
      item.secondary_hex,
      item.category,
    );
    return {
      ...item,
      user_id: userId,
      image_path: svgUrl,
      cutout_path: svgUrl,
      created_at: now,
    };
  });
}

export const useWardrobeStore = defineStore('wardrobe', () => {
  const items = ref<WardrobeItem[]>([]);
  const statsMap = ref<Record<string, WardrobeItemStats>>({});
  const resolvedUrls = ref<Record<string, string>>({});
  const isLoading = ref(false);
  const selectedCategory = ref<WardrobeCategory | 'all'>('all');

  const itemsWithStats = computed<WardrobeItemWithStats[]>(() =>
    items.value.map((item) => {
      const st = statsMap.value[item.id];
      const totalWears = st?.total_wears ?? 0;
      const costPerWear =
        st?.cost_per_wear ??
        (item.purchase_price !== null
          ? totalWears > 0
            ? Math.round((item.purchase_price / totalWears) * 100) / 100
            : item.purchase_price
          : null);
      return {
        ...item,
        total_wears: totalWears,
        last_worn_date: st?.last_worn_date ?? null,
        cost_per_wear: costPerWear,
        resolved_image_url:
          resolvedUrls.value[item.id] || item.cutout_path || item.image_path,
      };
    }),
  );

  const filteredItems = computed(() => {
    if (selectedCategory.value === 'all') return itemsWithStats.value;
    return itemsWithStats.value.filter((i) => i.category === selectedCategory.value);
  });

  const itemById = computed(() => {
    const map = new Map<string, WardrobeItemWithStats>();
    for (const item of itemsWithStats.value) {
      map.set(item.id, item);
    }
    return map;
  });

  async function hydrateImageUrls(list: WardrobeItem[]) {
    await Promise.all(
      list.map(async (item) => {
        const target = item.cutout_path || item.image_path;
        if (!target) return;
        const resolved = await resolveWardrobeImageUrl(target);
        if (resolved) {
          resolvedUrls.value[item.id] = resolved;
        }
      }),
    );
  }

  async function fetchWardrobe() {
    const auth = useAuthStore();
    isLoading.value = true;
    try {
      if (!supabase || auth.isDemoMode) {
        if (items.value.length === 0) {
          items.value = buildDemoSeed(auth.userId);
          await hydrateImageUrls(items.value);
        }
        return;
      }

      const [itemsRes, statsRes] = await Promise.all([
        supabase
          .from('wardrobe_items')
          .select('*')
          .eq('user_id', auth.userId)
          .order('created_at', { ascending: false }),
        supabase
          .from('wardrobe_item_stats')
          .select('*')
          .eq('user_id', auth.userId),
      ]);

      if (!itemsRes.error && itemsRes.data) {
        items.value = itemsRes.data as WardrobeItem[];
        await hydrateImageUrls(items.value);
      }

      if (!statsRes.error && statsRes.data) {
        const next: Record<string, WardrobeItemStats> = {};
        for (const row of statsRes.data as WardrobeItemStats[]) {
          next[row.id] = row;
        }
        statsMap.value = next;
      }
    } finally {
      isLoading.value = false;
    }
  }

  function applyLocalStats(nextStats: Record<string, WardrobeItemStats>) {
    statsMap.value = { ...statsMap.value, ...nextStats };
  }

  async function addItem(
    metadata: Partial<AnalyzedItemMetadata>,
    originalBlob: Blob | null,
    cutoutBlob: Blob | null,
  ): Promise<WardrobeItem> {
    const auth = useAuthStore();
    const rawCat = String(metadata.category || 'top').toLowerCase() as WardrobeCategory;
    const category: WardrobeCategory = WARDROBE_CATEGORIES.includes(rawCat) ? rawCat : 'top';
    const rawMetal = String(metadata.metal_tone || 'none').toLowerCase() as MetalTone;
    const metalTone: MetalTone = METAL_TONES.includes(rawMetal) ? rawMetal : 'none';
    const rawCurr = String(metadata.currency || auth.profile.preferred_currency || 'CHF').toUpperCase();
    const currency: CurrencyCode =
      rawCurr === 'EUR' || rawCurr === 'USD' || rawCurr === 'CHF' ? rawCurr : 'CHF';
    const parsedPrice =
      metadata.purchase_price !== null &&
      metadata.purchase_price !== undefined &&
      String(metadata.purchase_price) !== '' &&
      Number.isFinite(Number(metadata.purchase_price))
        ? Number(metadata.purchase_price)
        : null;
    const name = metadata.name?.trim() || 'Untitled Piece';
    const primaryHex = metadata.primary_hex || '#17171E';

    let imagePath = createGarmentSvgDataUrl(
      metadata.brand || name,
      primaryHex,
      metadata.secondary_hex ?? null,
      category,
    );
    let cutoutPath: string | null = imagePath;

    if (originalBlob) {
      imagePath = await uploadWardrobeBlob(auth.userId, originalBlob, 'original');
      cutoutPath = cutoutBlob
        ? await uploadWardrobeBlob(auth.userId, cutoutBlob, 'cutout')
        : null;
    }

    const newItem: WardrobeItem = {
      id: crypto.randomUUID(),
      user_id: auth.userId,
      name,
      category,
      subcategory: metadata.subcategory ?? null,
      image_path: imagePath,
      cutout_path: cutoutPath,
      primary_hex: primaryHex,
      secondary_hex: metadata.secondary_hex ?? null,
      material: metadata.material ?? null,
      care_composition: metadata.care_composition ?? null,
      formality: Math.min(5, Math.max(1, Math.round(Number(metadata.formality || 3)))),
      seasons: metadata.seasons?.length ? metadata.seasons : ['all_season'],
      weather_tags: metadata.weather_tags ?? [],
      metal_tone: metalTone,
      in_laundry: false,
      wears_since_wash: 0,
      notes: metadata.notes ?? null,
      brand: metadata.brand?.trim() || null,
      sku_code: metadata.sku_code?.trim() || null,
      purchase_price: parsedPrice,
      currency,
      source_url: metadata.source_url?.trim() || null,
      created_at: new Date().toISOString(),
    };

    if (supabase && !auth.isDemoMode) {
      const { data, error } = await supabase
        .from('wardrobe_items')
        .insert(newItem)
        .select('*')
        .single();
      if (error) throw error;
      const saved = data as WardrobeItem;
      items.value.unshift(saved);
      await hydrateImageUrls([saved]);
      return saved;
    }

    items.value.unshift(newItem);
    await hydrateImageUrls([newItem]);
    return newItem;
  }

  async function toggleLaundry(itemId: string) {
    const auth = useAuthStore();
    const target = items.value.find((i) => i.id === itemId);
    if (!target) return;

    const nextLaundry = !target.in_laundry;
    const nextWearsSinceWash = nextLaundry ? target.wears_since_wash : 0;

    target.in_laundry = nextLaundry;
    target.wears_since_wash = nextWearsSinceWash;

    if (supabase && !auth.isDemoMode) {
      await supabase
        .from('wardrobe_items')
        .update({
          in_laundry: nextLaundry,
          wears_since_wash: nextWearsSinceWash,
          updated_at: new Date().toISOString(),
        })
        .eq('id', itemId);
    }
  }

  async function incrementWearsSinceWash(itemIds: string[]) {
    const auth = useAuthStore();
    for (const id of itemIds) {
      const target = items.value.find((i) => i.id === id);
      if (!target) continue;
      target.wears_since_wash += 1;
      if (supabase && !auth.isDemoMode) {
        await supabase
          .from('wardrobe_items')
          .update({
            wears_since_wash: target.wears_since_wash,
            updated_at: new Date().toISOString(),
          })
          .eq('id', id);
      }
    }
  }

  async function removeItem(itemId: string) {
    const auth = useAuthStore();
    items.value = items.value.filter((i) => i.id !== itemId);
    if (supabase && !auth.isDemoMode) {
      await supabase.from('wardrobe_items').delete().eq('id', itemId);
    }
  }

  return {
    items,
    statsMap,
    itemsWithStats,
    filteredItems,
    itemById,
    isLoading,
    selectedCategory,
    fetchWardrobe,
    applyLocalStats,
    addItem,
    toggleLaundry,
    incrementWearsSinceWash,
    removeItem,
  };
});
