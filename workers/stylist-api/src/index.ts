import { GoogleGenAI } from '@google/genai';
import {
  ANALYZE_ITEM_SCHEMA,
  IMPORT_URL_NORMALIZE_SCHEMA,
  SCAN_TAG_OCR_SCHEMA,
  STYLE_OUTFIT_SCHEMA,
  type AnalyzedItemMetadata,
  type AnalyzeItemRequest,
  type CurrencyCode,
  type ImportUrlRequest,
  type ImportUrlResponse,
  type OutfitSuggestion,
  type ProxyImageRequest,
  type ScanTagRequest,
  type ScanTagResponse,
  type StyleOutfitRequest,
  type StyleOutfitResponse,
  type WardrobeItem,
} from '@atelier/shared';

export interface Env {
  GEMINI_API_KEY: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY?: string;
  ALLOWED_ORIGIN: string;
  VISION_MODEL: string;
  STYLIST_MODEL: string;
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_REDIRECTS = 3;
const DIRECT_FETCH_TIMEOUT_MS = 5000;

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9,de-CH;q=0.8',
};

function buildCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowedList = (env.ALLOWED_ORIGIN || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  let allowOrigin = allowedList[0] ?? '*';
  if (allowedList.includes('*')) {
    allowOrigin = '*';
  } else if (origin && allowedList.includes(origin)) {
    allowOrigin = origin;
  } else if (origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    allowOrigin = origin;
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(
  data: unknown,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  });
}

async function verifySupabaseJwt(request: Request, env: Env): Promise<{ userId: string } | null> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const supabaseUrl = env.SUPABASE_URL?.replace(/\/+$/, '');
  if (!supabaseUrl) return null;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (env.SUPABASE_ANON_KEY) {
    headers.apikey = env.SUPABASE_ANON_KEY;
  }

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: string };
    if (!user?.id) return null;
    return { userId: user.id };
  } catch {
    return null;
  }
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }

  // IPv4 literal check
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) || // Link-local / cloud metadata (169.254.169.254)
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) || // CGNAT
      a >= 224
    ) {
      return true;
    }
  }

  // IPv6 private/link-local/loopback check
  if (host.includes(':')) {
    if (
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') ||
      host.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
  }

  return false;
}

function validateSafeHttpsUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (isPrivateOrBlockedHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function safeFetchWithRedirects(
  initialUrl: string,
  init: RequestInit,
  maxRedirects = MAX_REDIRECTS,
): Promise<Response> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validated = validateSafeHttpsUrl(currentUrl);
    if (!validated) {
      throw new Error('Blocked or invalid HTTPS URL');
    }

    const res = await fetch(validated.toString(), {
      ...init,
      redirect: 'manual',
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('Location');
      if (!location) {
        throw new Error('Redirect response missing Location header');
      }
      if (hop === maxRedirects) {
        throw new Error('Maximum redirect limit exceeded');
      }
      currentUrl = new URL(location, validated).toString();
      continue;
    }

    return res;
  }

  throw new Error('Maximum redirect limit exceeded');
}

function parseJsonSafe<T>(text: string | undefined): T | null {
  if (!text) return null;
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

interface ExtractedPageSignals {
  jsonLdProducts: Record<string, unknown>[];
  og: Record<string, string>;
  title: string | null;
  images: string[];
}

function extractHtmlProductSignals(html: string, baseUrl: string): ExtractedPageSignals {
  const jsonLdProducts: Record<string, unknown>[] = [];
  const og: Record<string, string> = {};
  const imageSet = new Set<string>();

  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : null;

  // Parse JSON-LD script blocks
  const ldRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch: RegExpExecArray | null;
  while ((ldMatch = ldRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(ldMatch[1].trim()) as unknown;
      const nodes = Array.isArray(parsed)
        ? parsed
        : typeof parsed === 'object' && parsed !== null && '@graph' in parsed
          ? ((parsed as { '@graph': unknown[] })['@graph'] ?? [])
          : [parsed];

      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const record = node as Record<string, unknown>;
        const rawType = record['@type'];
        const types = Array.isArray(rawType) ? rawType : [rawType];
        if (types.some((t) => t === 'Product' || t === 'ProductGroup')) {
          jsonLdProducts.push(record);
          const imgs = record.image;
          if (typeof imgs === 'string') {
            imageSet.add(new URL(imgs, baseUrl).toString());
          } else if (Array.isArray(imgs)) {
            for (const entry of imgs) {
              if (typeof entry === 'string') {
                imageSet.add(new URL(entry, baseUrl).toString());
              } else if (entry && typeof entry === 'object' && typeof (entry as { url?: string }).url === 'string') {
                imageSet.add(new URL((entry as { url: string }).url, baseUrl).toString());
              }
            }
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  // Parse OpenGraph & product meta tags
  const metaRegex = /<meta\s+[^>]*>/gi;
  let metaMatch: RegExpExecArray | null;
  while ((metaMatch = metaRegex.exec(html)) !== null) {
    const tag = metaMatch[0];
    const propMatch = tag.match(/(?:property|name)=["']([^"']+)["']/i);
    const contentMatch = tag.match(/content=["']([^"']+)["']/i);
    if (!propMatch || !contentMatch) continue;
    const key = propMatch[1].toLowerCase();
    const val = contentMatch[1].trim();
    if (
      key.startsWith('og:') ||
      key.startsWith('product:') ||
      key === 'twitter:image' ||
      key === 'description'
    ) {
      og[key] = val;
      if (key === 'og:image' || key === 'og:image:secure_url' || key === 'twitter:image') {
        try {
          imageSet.add(new URL(val, baseUrl).toString());
        } catch {
          // Ignore invalid URL
        }
      }
    }
  }

  const images = Array.from(imageSet)
    .filter((u) => validateSafeHttpsUrl(u) !== null)
    .slice(0, 6);

  return { jsonLdProducts, og, title, images };
}

function normalizeCurrency(raw: unknown): CurrencyCode {
  if (typeof raw !== 'string') return 'CHF';
  const upper = raw.toUpperCase().trim();
  if (upper === 'EUR' || upper === 'USD' || upper === 'CHF') return upper;
  return 'CHF';
}

function dedupeHttpsImages(urls: unknown[], limit = 4): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of urls) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    if (!validateSafeHttpsUrl(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= limit) break;
  }
  return out;
}

async function handleAnalyzeItem(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const body = (await request.json()) as AnalyzeItemRequest;
  if (!body?.imageBase64 || !body?.mimeType) {
    return jsonResponse({ error: 'imageBase64 and mimeType are required' }, 400, corsHeaders);
  }

  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  const response = await ai.models.generateContent({
    model: env.VISION_MODEL || 'gemini-2.5-flash',
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: body.mimeType,
              data: body.imageBase64,
            },
          },
          {
            text:
              'Analyze this garment or accessory for a luxury digital wardrobe. Return structured JSON with concise editorial name, category (one of outerwear, top, bottom, shoes, hat, watch, jewelry, accessory), primary_hex, secondary_hex, material, formality (1-5), seasons, weather_tags, metal_tone, and optional brand/notes.',
          },
        ],
      },
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: ANALYZE_ITEM_SCHEMA as unknown as Record<string, unknown>,
    },
  });

  const parsed = parseJsonSafe<Partial<AnalyzedItemMetadata>>(response.text);
  if (!parsed) {
    return jsonResponse({ error: 'Failed to parse vision metadata' }, 502, corsHeaders);
  }

  return jsonResponse({ item: parsed }, 200, corsHeaders);
}

async function handleImportUrl(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const body = (await request.json()) as ImportUrlRequest;
  const validatedUrl = body?.url ? validateSafeHttpsUrl(body.url) : null;
  if (!validatedUrl) {
    return jsonResponse({ error: 'A valid public https:// product URL is required' }, 400, corsHeaders);
  }

  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  let directBlocked = false;
  let partialSignals: ExtractedPageSignals | null = null;

  // Tier 1: Direct Extract (5s timeout + browser headers)
  try {
    const res = await safeFetchWithRedirects(validatedUrl.toString(), {
      method: 'GET',
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(DIRECT_FETCH_TIMEOUT_MS),
    });

    if (res.status === 403 || res.status === 429 || !res.ok) {
      directBlocked = true;
    } else {
      const html = await res.text();
      if (!html || html.length < 400) {
        directBlocked = true;
      } else {
        partialSignals = extractHtmlProductSignals(html, validatedUrl.toString());
        const hasRichSignals =
          partialSignals.jsonLdProducts.length > 0 ||
          Boolean(partialSignals.og['og:title'] && partialSignals.images.length > 0);

        if (hasRichSignals) {
          const normRes = await ai.models.generateContent({
            model: env.VISION_MODEL || 'gemini-2.5-flash',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Normalize the extracted e-commerce product metadata into Atelier wardrobe fields.
Always populate "brand" (use JSON-LD brand, og:site_name, or infer from the domain name like bluemint.com -> Bluemint) and "purchase_price" + "currency" (from JSON-LD offers.price / priceCurrency or og:price:amount / product:price:amount).
URL: ${validatedUrl.toString()}
Signals: ${JSON.stringify(partialSignals).slice(0, 12000)}`,
                  },
                ],
              },
            ],
            config: {
              responseMimeType: 'application/json',
              responseSchema: IMPORT_URL_NORMALIZE_SCHEMA as unknown as Record<string, unknown>,
            },
          });

          const normalized = parseJsonSafe<
            Partial<AnalyzedItemMetadata> & { candidate_images?: string[] }
          >(normRes.text);

          if (normalized?.name) {
            const candidates = dedupeHttpsImages(
              [...(partialSignals.images ?? []), ...(normalized.candidate_images ?? [])],
              4,
            );
            const result: ImportUrlResponse = {
              extraction_tier: 'direct',
              item: {
                ...normalized,
                currency: normalizeCurrency(normalized.currency),
                source_url: validatedUrl.toString(),
              },
              candidate_images: candidates,
            };
            return jsonResponse(result, 200, corsHeaders);
          }
        } else {
          directBlocked = true;
        }
      }
    }
  } catch {
    directBlocked = true;
  }

  // Tier 2: Search Grounding Fallback (urlContext + googleSearch)
  if (directBlocked) {
    try {
      const groundedPrompt = `Inspect and research this fashion product URL: ${validatedUrl.toString()}
Extract the official product name, category (outerwear, top, bottom, shoes, hat, watch, jewelry, accessory), brand, SKU/article code, fabric composition, colorway (with primary_hex), estimated formality (1-5), seasons, weather_tags, metal_tone, price, currency (CHF/EUR/USD), and up to 4 clean official studio product image URLs (https:// only).
Return ONLY a valid JSON object matching keys: name, category, subcategory, brand, sku_code, purchase_price, currency, primary_hex, secondary_hex, material, care_composition, formality, seasons, weather_tags, metal_tone, candidate_images.`;

      const groundedRes = await ai.models.generateContent({
        model: env.STYLIST_MODEL || 'gemini-2.5-pro',
        contents: [{ role: 'user', parts: [{ text: groundedPrompt }] }],
        config: {
          tools: [{ urlContext: {} }, { googleSearch: {} }],
        },
      });

      const grounded = parseJsonSafe<
        Partial<AnalyzedItemMetadata> & { candidate_images?: string[] }
      >(groundedRes.text);

      if (grounded?.name) {
        const candidates = dedupeHttpsImages(
          [...(grounded.candidate_images ?? []), ...(partialSignals?.images ?? [])],
          4,
        );
        const result: ImportUrlResponse = {
          extraction_tier: 'grounded',
          item: {
            ...grounded,
            currency: normalizeCurrency(grounded.currency),
            source_url: validatedUrl.toString(),
          },
          candidate_images: candidates,
        };
        return jsonResponse(result, 200, corsHeaders);
      }
    } catch {
      // Fall through to Tier 3 graceful fallback
    }
  }

  // Tier 3: Graceful Fallback
  const fallback: ImportUrlResponse = {
    extraction_tier: 'fallback',
    item: {
      name: partialSignals?.og['og:title'] ?? partialSignals?.title ?? undefined,
      brand: partialSignals?.og['product:brand'] ?? undefined,
      currency: normalizeCurrency(partialSignals?.og['product:price:currency']),
      purchase_price: partialSignals?.og['product:price:amount']
        ? Number(partialSignals.og['product:price:amount'])
        : null,
      source_url: validatedUrl.toString(),
    },
    candidate_images: dedupeHttpsImages(partialSignals?.images ?? [], 4),
    partial_data: {
      hostname: validatedUrl.hostname,
      title: partialSignals?.title ?? null,
      og: partialSignals?.og ?? {},
    },
    hint: 'Paste an image URL to complete.',
  };

  return jsonResponse(fallback, 200, corsHeaders);
}

async function handleScanTag(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const body = (await request.json()) as ScanTagRequest;
  if (!body?.imageBase64 || !body?.mimeType) {
    return jsonResponse({ error: 'imageBase64 and mimeType are required' }, 400, corsHeaders);
  }

  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

  // Step 1: Vision OCR of care label / hangtag
  const ocrRes = await ai.models.generateContent({
    model: env.VISION_MODEL || 'gemini-2.5-flash',
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: body.mimeType,
              data: body.imageBase64,
            },
          },
          {
            text: `Perform precision OCR on this garment care label or hangtag.
Extract:
- brand (e.g., Levi's, Uniqlo, Nike, Diesel, Nove25, Bluemint)
- sku_code (specifically parse Levi's PC9 9-digit codes like 00505-4886, Uniqlo 6-digit codes, Nike XXXXXX-XXX style-color codes, Diesel article codes like X08516 PR666 T8013, or barcode/EAN)
- care_composition (exact fiber percentages printed on the wash tag, verbatim)
- color_code (printed color code if present)
- product_hint (any model name or garment description printed on the tag)`,
          },
        ],
      },
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: SCAN_TAG_OCR_SCHEMA as unknown as Record<string, unknown>,
    },
  });

  const ocr = parseJsonSafe<ScanTagResponse['ocr']>(ocrRes.text) ?? {
    brand: null,
    sku_code: null,
    care_composition: null,
    color_code: null,
    product_hint: null,
  };

  let enriched = false;
  let item: Partial<AnalyzedItemMetadata> = {
    brand: ocr.brand,
    sku_code: ocr.sku_code,
    care_composition: ocr.care_composition,
    material: ocr.care_composition,
    name: [ocr.brand, ocr.product_hint].filter(Boolean).join(' ') || undefined,
  };
  let candidateImages: string[] = [];

  // Step 2: Enrich via Google Search if brand + sku_code or product_hint found
  const canSearch = Boolean((ocr.brand && ocr.sku_code) || ocr.product_hint);
  if (canSearch) {
    try {
      const searchQuery = [ocr.brand, ocr.sku_code, ocr.color_code, ocr.product_hint]
        .filter(Boolean)
        .join(' ');

      const enrichRes = await ai.models.generateContent({
        model: env.STYLIST_MODEL || 'gemini-2.5-pro',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Search for the official apparel product matching: "${searchQuery}".
Return ONLY a JSON object with keys: name, category (outerwear, top, bottom, shoes, hat, watch, jewelry, accessory), subcategory, brand, sku_code, purchase_price, currency (CHF/EUR/USD), primary_hex, secondary_hex, material, formality (1-5), seasons, weather_tags, metal_tone, source_url, candidate_images (up to 4 clean official https:// studio product image URLs).`,
              },
            ],
          },
        ],
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const parsed = parseJsonSafe<
        Partial<AnalyzedItemMetadata> & { candidate_images?: string[] }
      >(enrichRes.text);

      if (parsed) {
        enriched = true;
        candidateImages = dedupeHttpsImages(parsed.candidate_images ?? [], 4);
        // Strictly preserve exact physical care_composition from the tag OCR
        item = {
          ...parsed,
          brand: ocr.brand ?? parsed.brand ?? null,
          sku_code: ocr.sku_code ?? parsed.sku_code ?? null,
          care_composition: ocr.care_composition ?? parsed.care_composition ?? null,
          currency: normalizeCurrency(parsed.currency),
        };
      }
    } catch {
      // Keep OCR-only result on search failure
    }
  }

  const payload: ScanTagResponse = {
    ocr,
    item,
    candidate_images: candidateImages,
    enriched,
  };

  return jsonResponse(payload, 200, corsHeaders);
}

async function handleProxyImage(
  request: Request,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const body = (await request.json()) as ProxyImageRequest;
  if (!body?.imageUrl) {
    return jsonResponse({ error: 'imageUrl is required' }, 400, corsHeaders);
  }

  let upstream: Response;
  try {
    upstream = await safeFetchWithRedirects(body.imageUrl, {
      method: 'GET',
      headers: {
        'User-Agent': BROWSER_HEADERS['User-Agent'],
        Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Image URL rejected';
    return jsonResponse({ error: message }, 400, corsHeaders);
  }

  if (!upstream.ok) {
    return jsonResponse({ error: `Upstream returned ${upstream.status}` }, 502, corsHeaders);
  }

  const contentType = upstream.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().startsWith('image/')) {
    return jsonResponse({ error: 'Upstream resource is not an image' }, 415, corsHeaders);
  }

  const contentLengthHeader = upstream.headers.get('Content-Length');
  if (contentLengthHeader && Number(contentLengthHeader) > MAX_IMAGE_BYTES) {
    return jsonResponse({ error: 'Image exceeds 8 MB limit' }, 413, corsHeaders);
  }

  const buffer = await upstream.arrayBuffer();
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    return jsonResponse({ error: 'Image exceeds 8 MB limit' }, 413, corsHeaders);
  }

  return new Response(buffer, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(buffer.byteLength),
      'Cache-Control': 'private, max-age=3600',
      ...corsHeaders,
    },
  });
}

async function handleStyleOutfit(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const body = (await request.json()) as StyleOutfitRequest;
  if (!Array.isArray(body?.wardrobeItems) || body.wardrobeItems.length === 0) {
    return jsonResponse({ error: 'wardrobeItems array is required' }, 400, corsHeaders);
  }

  const availableItems = body.wardrobeItems.filter((item) => !item.in_laundry);
  const catalog = availableItems.length > 0 ? availableItems : body.wardrobeItems;
  const catalogIds = new Set(catalog.map((i) => i.id));

  const compactCatalog = catalog.map((item: WardrobeItem) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    brand: item.brand,
    primary_hex: item.primary_hex,
    secondary_hex: item.secondary_hex,
    material: item.material,
    formality: item.formality,
    seasons: item.seasons,
    weather_tags: item.weather_tags,
    metal_tone: item.metal_tone,
  }));

  const wearCtx = body.wearContext ?? {
    recent_item_ids_last_5d: [],
    neglected_in_season_ids: [],
    revive_mode: false,
    anchor_item_id: null,
  };

  const prompt = `You are Atelier AI, an editorial personal stylist.
Assemble one cohesive, weather-appropriate outfit using ONLY item IDs from the provided wardrobe catalog.

STRICT RULES:
1. ANTI-REPEAT RULE: Do NOT select tops, hats, watch bands, or jewelry whose IDs appear in recent_item_ids_last_5d (${JSON.stringify(wearCtx.recent_item_ids_last_5d)}). High-rotation outerwear/coats, shoes, and belts/accessories MAY be repeated when appropriate.
2. ANCHOR ITEM RULE: ${
    wearCtx.anchor_item_id
      ? `You MUST include item ID "${wearCtx.anchor_item_id}" and harmoniously balance colors, proportions, and hardware/metal tones around it.`
      : 'No anchor item locked.'
  }
3. REVIVE MODE RULE: ${
    wearCtx.revive_mode && wearCtx.neglected_in_season_ids.length > 0
      ? `Revive Mode is ON. You MUST include at least one item from neglected_in_season_ids (${JSON.stringify(wearCtx.neglected_in_season_ids)}), set revived_item_id to that ID, and explicitly celebrate bringing it back in the styling rationale.`
      : 'Revive Mode is off.'
  }
4. METAL & COLOR HARMONY: Keep watch, jewelry, and belt/hardware metal tones cohesive unless intentionally mixed. Match formality to the occasion and climate.

USER PROFILE: ${JSON.stringify(body.profile ?? {})}
STYLE CONTEXT: ${JSON.stringify(body.context ?? {})}
WARDROBE CATALOG: ${JSON.stringify(compactCatalog)}`;

  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  const modelName = env.STYLIST_MODEL || 'gemini-2.5-pro';

  const response = await ai.models.generateContent({
    model: modelName,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    config: {
      responseMimeType: 'application/json',
      responseSchema: STYLE_OUTFIT_SCHEMA as unknown as Record<string, unknown>,
    },
  });

  const suggestion = parseJsonSafe<OutfitSuggestion>(response.text);
  if (!suggestion || !Array.isArray(suggestion.item_ids)) {
    return jsonResponse({ error: 'Stylist failed to return a valid outfit' }, 502, corsHeaders);
  }

  // Sanitize returned IDs to guaranteed catalog IDs & enforce anchor_item_id
  const validIds = suggestion.item_ids.filter((id) => catalogIds.has(id));
  if (wearCtx.anchor_item_id && catalogIds.has(wearCtx.anchor_item_id) && !validIds.includes(wearCtx.anchor_item_id)) {
    validIds.unshift(wearCtx.anchor_item_id);
  }

  const payload: StyleOutfitResponse = {
    outfit: {
      ...suggestion,
      item_ids: Array.from(new Set(validIds)),
    },
    model: modelName,
  };

  return jsonResponse(payload, 200, corsHeaders);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const corsHeaders = buildCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);

    if (url.pathname === '/health' && request.method === 'GET') {
      return jsonResponse({ status: 'ok', service: 'atelier-stylist-api' }, 200, corsHeaders);
    }

    if (!url.pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'Not found' }, 404, corsHeaders);
    }

    // Supabase JWT Auth Guard for all /api/* routes
    const auth = await verifySupabaseJwt(request, env);
    if (!auth) {
      return jsonResponse({ error: 'Unauthorized: valid Supabase JWT required' }, 401, corsHeaders);
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
    }

    try {
      switch (url.pathname) {
        case '/api/analyze-item':
          return await handleAnalyzeItem(request, env, corsHeaders);
        case '/api/import-url':
          return await handleImportUrl(request, env, corsHeaders);
        case '/api/scan-tag':
          return await handleScanTag(request, env, corsHeaders);
        case '/api/proxy-image':
          return await handleProxyImage(request, corsHeaders);
        case '/api/style-outfit':
          return await handleStyleOutfit(request, env, corsHeaders);
        default:
          return jsonResponse({ error: 'Unknown API endpoint' }, 404, corsHeaders);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal server error';
      return jsonResponse({ error: message }, 500, corsHeaders);
    }
  },
};
