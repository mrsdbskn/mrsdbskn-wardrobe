// Gemini Structured JSON Schemas (compatible with @google/genai responseSchema)

export const ANALYZE_ITEM_SCHEMA = {
  type: 'OBJECT',
  properties: {
    name: { type: 'STRING', description: 'Concise editorial garment title (e.g., Charcoal Merino Crewneck)' },
    category: {
      type: 'STRING',
      enum: ['outerwear', 'top', 'bottom', 'shoes', 'hat', 'watch', 'jewelry', 'accessory'],
    },
    subcategory: { type: 'STRING', nullable: true },
    primary_hex: { type: 'STRING', description: '6-digit hex color like #1F242B' },
    secondary_hex: { type: 'STRING', nullable: true },
    material: { type: 'STRING', nullable: true },
    care_composition: { type: 'STRING', nullable: true },
    formality: { type: 'INTEGER', description: 'Integer from 1 (athleisure) to 5 (black tie)' },
    seasons: {
      type: 'ARRAY',
      items: {
        type: 'STRING',
        enum: ['spring', 'summer', 'autumn', 'winter', 'all_season'],
      },
    },
    weather_tags: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    metal_tone: {
      type: 'STRING',
      enum: ['silver', 'gold', 'rose_gold', 'black', 'titanium', 'none'],
    },
    brand: { type: 'STRING', nullable: true },
    notes: { type: 'STRING', nullable: true },
  },
  required: [
    'name',
    'category',
    'primary_hex',
    'formality',
    'seasons',
    'weather_tags',
    'metal_tone',
  ],
} as const;

export const IMPORT_URL_NORMALIZE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    name: { type: 'STRING' },
    category: {
      type: 'STRING',
      enum: ['outerwear', 'top', 'bottom', 'shoes', 'hat', 'watch', 'jewelry', 'accessory'],
    },
    subcategory: { type: 'STRING', nullable: true },
    brand: { type: 'STRING', nullable: true },
    sku_code: { type: 'STRING', nullable: true },
    purchase_price: { type: 'NUMBER', nullable: true },
    currency: { type: 'STRING', enum: ['CHF', 'EUR', 'USD'] },
    primary_hex: { type: 'STRING' },
    secondary_hex: { type: 'STRING', nullable: true },
    material: { type: 'STRING', nullable: true },
    care_composition: { type: 'STRING', nullable: true },
    formality: { type: 'INTEGER' },
    seasons: {
      type: 'ARRAY',
      items: {
        type: 'STRING',
        enum: ['spring', 'summer', 'autumn', 'winter', 'all_season'],
      },
    },
    weather_tags: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    metal_tone: {
      type: 'STRING',
      enum: ['silver', 'gold', 'rose_gold', 'black', 'titanium', 'none'],
    },
    candidate_images: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
  },
  required: [
    'name',
    'category',
    'primary_hex',
    'formality',
    'seasons',
    'weather_tags',
    'metal_tone',
    'currency',
  ],
} as const;

export const SCAN_TAG_OCR_SCHEMA = {
  type: 'OBJECT',
  properties: {
    brand: { type: 'STRING', nullable: true },
    sku_code: {
      type: 'STRING',
      nullable: true,
      description: 'Model/article SKU such as Levis PC9 (00505-4886), Uniqlo 6-digit, Nike XXXXXX-XXX, Diesel X08516 PR666 T8013, or barcode',
    },
    care_composition: {
      type: 'STRING',
      nullable: true,
      description: 'Exact fiber composition percentages printed on wash/care label',
    },
    color_code: { type: 'STRING', nullable: true },
    product_hint: { type: 'STRING', nullable: true },
  },
  required: ['brand', 'sku_code', 'care_composition', 'color_code', 'product_hint'],
} as const;

export const STYLE_OUTFIT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'Short editorial look title' },
    item_ids: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: 'Exact wardrobe item UUIDs selected for this outfit',
    },
    rationale: {
      type: 'STRING',
      description: 'Concise styling rationale referencing climate, occasion, and any revived/anchored piece',
    },
    color_harmony: { type: 'STRING' },
    metal_harmony: { type: 'STRING' },
    revived_item_id: { type: 'STRING', nullable: true },
    formality_score: { type: 'INTEGER' },
  },
  required: [
    'title',
    'item_ids',
    'rationale',
    'color_harmony',
    'metal_harmony',
    'formality_score',
  ],
} as const;
