export type WardrobeCategory =
  | 'outerwear'
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'hat'
  | 'watch'
  | 'jewelry'
  | 'accessory';

export const WARDROBE_CATEGORIES: readonly WardrobeCategory[] = [
  'outerwear',
  'top',
  'bottom',
  'shoes',
  'hat',
  'watch',
  'jewelry',
  'accessory',
] as const;

export type MetalTone = 'silver' | 'gold' | 'rose_gold' | 'black' | 'titanium' | 'none';

export const METAL_TONES: readonly MetalTone[] = [
  'silver',
  'gold',
  'rose_gold',
  'black',
  'titanium',
  'none',
] as const;

export type SeasonTag = 'spring' | 'summer' | 'autumn' | 'winter' | 'all_season';

export type CurrencyCode = 'CHF' | 'EUR' | 'USD';

export interface UserProfile {
  id: string;
  display_name: string | null;
  preferred_currency: CurrencyCode;
  preferred_metal_tones: MetalTone[];
  style_archetypes: string[];
  latitude: number | null;
  longitude: number | null;
  location_name: string | null;
}

export interface WardrobeItem {
  id: string;
  user_id: string;
  name: string;
  category: WardrobeCategory;
  subcategory: string | null;
  image_path: string;
  cutout_path: string | null;
  primary_hex: string;
  secondary_hex: string | null;
  material: string | null;
  care_composition: string | null;
  formality: number; // 1..5
  seasons: SeasonTag[];
  weather_tags: string[];
  metal_tone: MetalTone;
  in_laundry: boolean;
  wears_since_wash: number;
  notes: string | null;
  brand: string | null;
  sku_code: string | null;
  purchase_price: number | null;
  currency: CurrencyCode;
  source_url: string | null;
  created_at: string;
  updated_at?: string;
}

export interface WardrobeItemStats {
  id: string;
  user_id: string;
  total_wears: number;
  last_worn_date: string | null;
  cost_per_wear: number | null;
}

export interface WardrobeItemWithStats extends WardrobeItem {
  total_wears: number;
  last_worn_date: string | null;
  cost_per_wear: number | null;
  resolved_image_url?: string;
}

export interface Lookbook {
  id: string;
  user_id: string;
  title: string;
  occasion: string | null;
  rationale: string | null;
  item_ids: string[];
  weather_summary: string | null;
  temp_c: number | null;
  created_at: string;
}

export interface WearLog {
  id: string;
  user_id: string;
  worn_date: string; // YYYY-MM-DD
  lookbook_id: string | null;
  occasion: string | null;
  location_name: string | null;
  temp_c: number | null;
  weather_code: number | null;
  item_ids: string[];
  rating: number | null; // 1..5
  notes: string | null;
  created_at: string;
}

export interface WeatherSnapshot {
  temp_c: number;
  apparent_temp_c: number;
  weather_code: number;
  condition_label: string;
  precipitation_prob: number;
  wind_kph: number;
  season: Exclude<SeasonTag, 'all_season'>;
  location_name: string;
}

export interface StyleContext {
  occasion: string;
  weather?: WeatherSnapshot | null;
  location_name?: string | null;
  target_formality?: number | null;
  preferred_metal_tone?: MetalTone | null;
  extra_notes?: string | null;
}

export interface WearContext {
  recent_item_ids_last_5d: string[];
  neglected_in_season_ids: string[];
  revive_mode: boolean;
  anchor_item_id: string | null;
}

export interface StyleOutfitRequest {
  profile: Partial<UserProfile>;
  wardrobeItems: WardrobeItem[];
  context: StyleContext;
  wearContext: WearContext;
}

export interface OutfitSuggestion {
  title: string;
  item_ids: string[];
  rationale: string;
  color_harmony: string;
  metal_harmony: string;
  revived_item_id: string | null;
  formality_score: number;
}

export interface StyleOutfitResponse {
  outfit: OutfitSuggestion;
  model: string;
}

export interface AnalyzeItemRequest {
  imageBase64: string;
  mimeType: string;
}

export interface AnalyzedItemMetadata {
  name: string;
  category: WardrobeCategory;
  subcategory: string | null;
  primary_hex: string;
  secondary_hex: string | null;
  material: string | null;
  care_composition: string | null;
  formality: number;
  seasons: SeasonTag[];
  weather_tags: string[];
  metal_tone: MetalTone;
  brand: string | null;
  sku_code: string | null;
  purchase_price: number | null;
  currency: CurrencyCode;
  source_url: string | null;
  notes: string | null;
}

export interface ImportUrlRequest {
  url: string;
}

export type ExtractionTier = 'direct' | 'grounded' | 'fallback';

export interface ImportUrlResponse {
  extraction_tier: ExtractionTier;
  item: Partial<AnalyzedItemMetadata>;
  candidate_images: string[];
  partial_data?: Record<string, unknown>;
  hint?: string;
}

export interface ScanTagRequest {
  imageBase64: string;
  mimeType: string;
}

export interface ScanTagResponse {
  ocr: {
    brand: string | null;
    sku_code: string | null;
    care_composition: string | null;
    color_code: string | null;
    product_hint: string | null;
  };
  item: Partial<AnalyzedItemMetadata>;
  candidate_images: string[];
  enriched: boolean;
}

export interface ProxyImageRequest {
  imageUrl: string;
}

export type AnalyticsRange = '30D' | '6M' | '1Y' | 'ALL';

export interface AnalyticsKpis {
  totalOutfits: number;
  utilization90dPct: number;
  activeItems90d: number;
  totalWardrobeItems: number;
  averageCpw: number | null;
  loggingStreakDays: number;
}

export interface TrendDataPoint {
  date: string;
  outfits: number;
  avgFormality: number;
  avgTempC: number | null;
}

export interface CpwDecayPoint {
  wearNumber: number;
  date: string;
  cpw: number;
}

export interface NeglectedStaple {
  item: WardrobeItemWithStats;
  daysSinceWorn: number | null;
}

export interface LaundryNudge {
  itemId: string;
  itemName: string;
  category: WardrobeCategory;
  wearsSinceWash: number;
  threshold: number;
}
