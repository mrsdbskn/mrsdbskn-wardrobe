import { ref } from 'vue';
import type { AnalyzedItemMetadata, ExtractionTier } from '@atelier/shared';
import {
  analyzeItemImage,
  importProductUrl,
  isApiConfigured,
  proxyExternalImage,
  scanCareTag,
} from '@/lib/api';
import { blobToBase64, blobToDataUrl } from '@/lib/supabase';

const MAX_DIMENSION_PX = 1024;

function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export async function downscaleToWebp(file: Blob, maxPx = MAX_DIMENSION_PX): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, width, height);
        return await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);

    return await new Promise<Blob>((resolve) => {
      canvas.toBlob(
        (blob) => resolve(blob || file),
        'image/webp',
        0.86,
      );
    });
  } finally {
    bitmap.close();
  }
}

async function floodFillStudioBackground(sourceBlob: Blob): Promise<Blob | null> {
  const bitmap = await createImageBitmap(sourceBlob);
  try {
    const w = bitmap.width;
    const h = bitmap.height;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(bitmap, 0, 0);
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // 1. Sample 4 corner patches (4x4 each) to detect uniform studio backdrop
    const samplePatch = (sx: number, sy: number) => {
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      for (let y = sy; y < Math.min(h, sy + 4); y++) {
        for (let x = sx; x < Math.min(w, sx + 4); x++) {
          const i = (y * w + x) * 4;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          count++;
        }
      }
      return [r / count, g / count, b / count] as const;
    };

    const corners = [
      samplePatch(0, 0),
      samplePatch(Math.max(0, w - 4), 0),
      samplePatch(0, Math.max(0, h - 4)),
      samplePatch(Math.max(0, w - 4), Math.max(0, h - 4)),
    ];

    const bgR = corners.reduce((s, c) => s + c[0], 0) / 4;
    const bgG = corners.reduce((s, c) => s + c[1], 0) / 4;
    const bgB = corners.reduce((s, c) => s + c[2], 0) / 4;

    const bgMin = Math.min(bgR, bgG, bgB);
    const bgMax = Math.max(bgR, bgG, bgB);

    // Must be a neutral light studio backdrop (#FFFFFF or light grey like #EEEEEE)
    if (bgMin < 210 || bgMax - bgMin > 18) {
      return null;
    }

    // All 4 corners must agree on the same studio backdrop color
    for (const [cr, cg, cb] of corners) {
      const dist = Math.hypot(cr - bgR, cg - bgG, cb - bgB);
      if (dist > 16) return null;
    }

    // Tight threshold for pure white (protects white-on-white tees), slightly wider for light-grey studio (cleans soft shadows)
    const isPureWhite = bgMin >= 248;
    const baseThreshold = isPureWhite ? 13 : 26;
    const featherBand = isPureWhite ? 16 : 22;

    const colorDist = (idx: number) =>
      Math.hypot(data[idx] - bgR, data[idx + 1] - bgG, data[idx + 2] - bgB);

    const isBackdropPixel = (idx: number) => {
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      if (dist <= baseThreshold) {
        // For light-grey studio, ensure shadow pixels are neutral grey, not pastel denim/fabric
        if (!isPureWhite) {
          const sat = Math.max(r, g, b) - Math.min(r, g, b);
          if (sat > 14) return false;
        }
        return true;
      }
      return false;
    };

    // 2. Perimeter BFS Flood-Fill
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    const enqueue = (x: number, y: number) => {
      const pos = y * w + x;
      if (visited[pos]) return;
      const idx = pos * 4;
      if (!isBackdropPixel(idx)) return;
      visited[pos] = 1;
      queue[tail++] = pos;
    };

    for (let x = 0; x < w; x++) {
      enqueue(x, 0);
      enqueue(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      enqueue(0, y);
      enqueue(w - 1, y);
    }

    while (head < tail) {
      const pos = queue[head++];
      const idx = pos * 4;
      data[idx + 3] = 0;

      const x = pos % w;
      const y = (pos - x) / w;
      if (x > 0) enqueue(x - 1, y);
      if (x < w - 1) enqueue(x + 1, y);
      if (y > 0) enqueue(x, y - 1);
      if (y < h - 1) enqueue(x, y + 1);
    }

    // 3. Anti-aliased 1px edge feathering to remove halo on dark OLED surfaces
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const pos = y * w + x;
        if (visited[pos]) continue;
        const touchesBg =
          visited[pos - 1] ||
          visited[pos + 1] ||
          visited[pos - w] ||
          visited[pos + w];
        if (!touchesBg) continue;

        const idx = pos * 4;
        const dist = colorDist(idx);
        if (dist < baseThreshold + featherBand) {
          const ratio = Math.max(0, Math.min(1, (dist - baseThreshold) / featherBand));
          data[idx + 3] = Math.round(data[idx + 3] * ratio);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // 4. Auto-trim transparent padding with 4% studio margin
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX > minX && maxY > minY) {
      const boxW = maxX - minX + 1;
      const boxH = maxY - minY + 1;
      const pad = Math.round(Math.max(boxW, boxH) * 0.04);
      const outW = boxW + pad * 2;
      const outH = boxH + pad * 2;
      const cropped = document.createElement('canvas');
      cropped.width = outW;
      cropped.height = outH;
      const cctx = cropped.getContext('2d');
      if (cctx) {
        cctx.drawImage(canvas, minX, minY, boxW, boxH, pad, pad, boxW, boxH);
        return await new Promise<Blob | null>((resolve) => {
          cropped.toBlob((blob) => resolve(blob), 'image/webp', 0.92);
        });
      }
    }

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/webp', 0.92);
    });
  } finally {
    bitmap.close();
  }
}

async function runLazyBackgroundRemoval(sourceBlob: Blob): Promise<Blob | null> {
  try {
    // Fast, adaptive studio cutout for white & light-grey e-commerce shots
    const studioCutout = await floodFillStudioBackground(sourceBlob);
    if (studioCutout) {
      return studioCutout;
    }

    // Lazy-load @imgly/background-removal for real-world camera photos
    const { removeBackground } = await import('@imgly/background-removal');
    const mobile = isMobileDevice();
    const cutout = await removeBackground(sourceBlob, {
      device: 'gpu',
      model: mobile ? 'isnet_quint8' : 'isnet_fp16',
      output: {
        format: 'image/webp',
        quality: 0.9,
      },
    });
    return cutout;
  } catch {
    return null;
  }
}

export function useWardrobeCapture() {
  const isProcessing = ref(false);
  const isCuttingOut = ref(false);
  const isAnalyzing = ref(false);
  const statusMessage = ref('');
  const errorMessage = ref('');

  const originalBlob = ref<Blob | null>(null);
  const cutoutBlob = ref<Blob | null>(null);
  const previewUrl = ref<string>('');
  const cutoutPreviewUrl = ref<string>('');
  const cutoutReady = ref(false);

  const candidateImages = ref<string[]>([]);
  const selectedCandidateUrl = ref<string>('');
  const extractionTier = ref<ExtractionTier | null>(null);
  const fallbackHint = ref<string>('');

  const ocrSummary = ref<{
    brand: string | null;
    sku_code: string | null;
    care_composition: string | null;
    color_code: string | null;
  } | null>(null);

  const draft = ref<Partial<AnalyzedItemMetadata>>({
    name: '',
    category: 'top',
    primary_hex: '#17171E',
    secondary_hex: null,
    material: '',
    care_composition: '',
    formality: 3,
    seasons: ['all_season'],
    weather_tags: [],
    metal_tone: 'none',
    brand: '',
    sku_code: '',
    purchase_price: null,
    currency: 'CHF',
    source_url: '',
    notes: '',
  });

  function resetCapture() {
    isProcessing.value = false;
    isCuttingOut.value = false;
    isAnalyzing.value = false;
    statusMessage.value = '';
    errorMessage.value = '';
    originalBlob.value = null;
    cutoutBlob.value = null;
    previewUrl.value = '';
    cutoutPreviewUrl.value = '';
    cutoutReady.value = false;
    candidateImages.value = [];
    selectedCandidateUrl.value = '';
    extractionTier.value = null;
    fallbackHint.value = '';
    ocrSummary.value = null;
    draft.value = {
      name: '',
      category: 'top',
      primary_hex: '#17171E',
      secondary_hex: null,
      material: '',
      care_composition: '',
      formality: 3,
      seasons: ['all_season'],
      weather_tags: [],
      metal_tone: 'none',
      brand: '',
      sku_code: '',
      purchase_price: null,
      currency: 'CHF',
      source_url: '',
      notes: '',
    };
  }

  function mergeDraft(partial: Partial<AnalyzedItemMetadata>) {
    draft.value = {
      ...draft.value,
      ...Object.fromEntries(
        Object.entries(partial).filter(([, val]) => val !== undefined && val !== null && val !== ''),
      ),
    };
  }

  // Branch A + Branch B in parallel for Photo capture
  async function processPhotoFile(file: File | Blob) {
    errorMessage.value = '';
    cutoutReady.value = false;
    cutoutPreviewUrl.value = '';
    isProcessing.value = true;
    statusMessage.value = 'Downscaling to studio WebP...';

    try {
      const scaled = await downscaleToWebp(file);
      originalBlob.value = scaled;
      previewUrl.value = await blobToDataUrl(scaled);

      isAnalyzing.value = true;
      isCuttingOut.value = true;
      statusMessage.value = 'Running Vision tagging & GPU studio cutout...';

      const base64 = await blobToBase64(scaled);

      const branchA = (async () => {
        if (!isApiConfigured) {
          mergeDraft({
            name: 'Studio Captured Piece',
            category: 'top',
            primary_hex: '#22262E',
            material: 'Cotton Blend',
            formality: 3,
            seasons: ['all_season'],
          });
          return;
        }
        try {
          const { item } = await analyzeItemImage({
            imageBase64: base64,
            mimeType: scaled.type || 'image/webp',
          });
          mergeDraft(item);
        } catch (err) {
          errorMessage.value =
            err instanceof Error ? err.message : 'Vision metadata tagging unavailable';
        } finally {
          isAnalyzing.value = false;
        }
      })();

      const branchB = (async () => {
        const stripped = await runLazyBackgroundRemoval(scaled);
        if (stripped) {
          cutoutBlob.value = stripped;
          cutoutPreviewUrl.value = await blobToDataUrl(stripped);
          cutoutReady.value = true;
        }
        isCuttingOut.value = false;
      })();

      await Promise.allSettled([branchA, branchB]);
      statusMessage.value = cutoutReady.value
        ? 'Studio cutout & Vision tags ready'
        : 'Vision tags ready';
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Failed to process photo';
    } finally {
      isProcessing.value = false;
      isAnalyzing.value = false;
      isCuttingOut.value = false;
    }
  }

  // Link importer via /api/import-url
  async function importFromLink(url: string) {
    const trimmed = url.trim();
    if (!trimmed) return;
    errorMessage.value = '';
    fallbackHint.value = '';
    isProcessing.value = true;
    statusMessage.value = 'Extracting retailer product DNA...';

    try {
      if (!isApiConfigured) {
        const parsed = new URL(trimmed);
        extractionTier.value = 'fallback';
        mergeDraft({
          name: `Imported ${parsed.hostname.replace(/^www\./, '')} Piece`,
          source_url: trimmed,
          currency: 'CHF',
        });
        fallbackHint.value = 'Connect VITE_API_BASE_URL for live extraction, or paste an image URL below.';
        return;
      }

      const res = await importProductUrl({ url: trimmed });
      extractionTier.value = res.extraction_tier;
      mergeDraft({ ...res.item, source_url: trimmed });
      candidateImages.value = res.candidate_images || [];
      fallbackHint.value = res.hint || '';

      if (candidateImages.value.length > 0) {
        await selectCandidateImage(candidateImages.value[0], false);
      }
      statusMessage.value =
        res.extraction_tier === 'direct'
          ? 'Extracted directly from product schema'
          : res.extraction_tier === 'grounded'
            ? 'Resolved via Search Grounding'
            : 'Partial extraction — paste an image URL to complete';
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'URL import failed';
    } finally {
      isProcessing.value = false;
    }
  }

  // Mirror external candidate URL through /api/proxy-image (SSRF-validated) + optional cutout
  async function selectCandidateImage(imageUrl: string, runCutout = false) {
    if (!imageUrl) return;
    selectedCandidateUrl.value = imageUrl;
    errorMessage.value = '';
    statusMessage.value = 'Mirroring studio image safely...';
    isProcessing.value = true;

    try {
      const mirroredBlob = isApiConfigured
        ? await proxyExternalImage({ imageUrl })
        : await fetch(imageUrl).then((r) => r.blob());

      const scaled = await downscaleToWebp(mirroredBlob);
      originalBlob.value = scaled;
      previewUrl.value = await blobToDataUrl(scaled);
      cutoutBlob.value = null;
      cutoutPreviewUrl.value = '';
      cutoutReady.value = false;

      if (runCutout) {
        await runCutoutOnCurrent();
      }
      statusMessage.value = 'Studio image mirrored';
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Could not mirror candidate image';
    } finally {
      isProcessing.value = false;
    }
  }

  async function runCutoutOnCurrent() {
    if (!originalBlob.value) return;
    isCuttingOut.value = true;
    statusMessage.value = 'Removing background on GPU...';
    try {
      const stripped = await runLazyBackgroundRemoval(originalBlob.value);
      if (stripped) {
        cutoutBlob.value = stripped;
        cutoutPreviewUrl.value = await blobToDataUrl(stripped);
        cutoutReady.value = true;
        statusMessage.value = 'Studio cutout applied';
      }
    } finally {
      isCuttingOut.value = false;
    }
  }

  // Scan inner care tag / hangtag via /api/scan-tag
  async function processCareTagFile(file: File | Blob) {
    errorMessage.value = '';
    isProcessing.value = true;
    statusMessage.value = 'Reading care label & SKU codes...';

    try {
      const scaled = await downscaleToWebp(file, 1024);
      const base64 = await blobToBase64(scaled);

      if (!isApiConfigured) {
        ocrSummary.value = {
          brand: "Levi's",
          sku_code: '00505-4886',
          care_composition: '99% Cotton, 1% Elastane',
          color_code: '4886',
        };
        mergeDraft({
          name: "Levi's 505 Regular Fit Indigo",
          brand: "Levi's",
          sku_code: '00505-4886',
          care_composition: '99% Cotton, 1% Elastane',
          material: 'Denim',
          category: 'bottom',
          primary_hex: '#22334A',
        });
        statusMessage.value = 'Demo OCR preview (connect API for live tag lookup)';
        return;
      }

      const res = await scanCareTag({
        imageBase64: base64,
        mimeType: scaled.type || 'image/webp',
      });

      ocrSummary.value = {
        brand: res.ocr.brand,
        sku_code: res.ocr.sku_code,
        care_composition: res.ocr.care_composition,
        color_code: res.ocr.color_code,
      };
      mergeDraft(res.item);
      candidateImages.value = res.candidate_images || [];

      if (candidateImages.value.length > 0) {
        await selectCandidateImage(candidateImages.value[0], false);
      } else {
        originalBlob.value = scaled;
        previewUrl.value = await blobToDataUrl(scaled);
      }

      statusMessage.value = res.enriched
        ? 'Tag recognized & matched to studio catalog'
        : 'Care label extracted';
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Tag scan failed';
    } finally {
      isProcessing.value = false;
    }
  }

  return {
    isProcessing,
    isCuttingOut,
    isAnalyzing,
    statusMessage,
    errorMessage,
    originalBlob,
    cutoutBlob,
    previewUrl,
    cutoutPreviewUrl,
    cutoutReady,
    candidateImages,
    selectedCandidateUrl,
    extractionTier,
    fallbackHint,
    ocrSummary,
    draft,
    resetCapture,
    processPhotoFile,
    importFromLink,
    selectCandidateImage,
    runCutoutOnCurrent,
    processCareTagFile,
  };
}
