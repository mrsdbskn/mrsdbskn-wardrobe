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

async function floodFillWhiteBackground(sourceBlob: Blob): Promise<Blob | null> {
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

    const isStudioWhite = (idx: number) =>
      data[idx] >= 246 && data[idx + 1] >= 246 && data[idx + 2] >= 246;

    // Only use studio-white flood-fill if all 4 corners are pure studio white
    const corners = [
      0,
      (w - 1) * 4,
      (h - 1) * w * 4,
      ((h - 1) * w + (w - 1)) * 4,
    ];
    if (!corners.every(isStudioWhite)) {
      return null;
    }

    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    const enqueue = (x: number, y: number) => {
      const pos = y * w + x;
      if (visited[pos]) return;
      const idx = pos * 4;
      if (!isStudioWhite(idx)) return;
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
      data[idx + 3] = 0; // Transparent

      const x = pos % w;
      const y = (pos - x) / w;
      if (x > 0) enqueue(x - 1, y);
      if (x < w - 1) enqueue(x + 1, y);
      if (y > 0) enqueue(x, y - 1);
      if (y < h - 1) enqueue(x, y + 1);
    }

    ctx.putImageData(imgData, 0, 0);
    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/webp', 0.92);
    });
  } finally {
    bitmap.close();
  }
}

async function runLazyBackgroundRemoval(sourceBlob: Blob): Promise<Blob | null> {
  try {
    // Fast, exact flood-fill for white-on-white e-commerce studio shots
    const studioWhiteCutout = await floodFillWhiteBackground(sourceBlob);
    if (studioWhiteCutout) {
      return studioWhiteCutout;
    }

    // Lazy-load @imgly/background-removal only when user invokes cutout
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
