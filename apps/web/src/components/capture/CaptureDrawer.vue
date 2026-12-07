<script setup lang="ts">
import { ref, watch } from 'vue';
import { Motion } from 'motion-v';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Link2,
  Loader2,
  ScanBarcode,
  Sparkles,
  Wand2,
  X,
} from '@lucide/vue';
import {
  METAL_TONES,
  WARDROBE_CATEGORIES,
  type CurrencyCode,
} from '@atelier/shared';
import {
  M3_MASK_INITIAL,
  M3_MASK_VISIBLE,
  useM3Motion,
} from '@/composables/useM3Motion';
import { useWardrobeCapture } from '@/composables/useWardrobeCapture';
import { convertToChf } from '@/lib/currency';
import { useWardrobeStore } from '@/stores/wardrobe';
import BlurIconTransition from '@/components/common/BlurIconTransition.vue';
import CandidatePicker from './CandidatePicker.vue';

export type CaptureTab = 'photo' | 'link' | 'tag';

const props = defineProps<{
  open: boolean;
  initialTab?: CaptureTab;
  initialUrl?: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'saved', itemName: string): void;
}>();

const wardrobe = useWardrobeStore();
const { spring, maskTransition, pulseTarget, triggerHaptic } = useM3Motion();
const capture = useWardrobeCapture();

const activeTab = ref<CaptureTab>('photo');
const linkInput = ref('');
const fallbackImageUrl = ref('');
const metadataOpen = ref(false);
const isSaving = ref(false);
const saveError = ref('');
const saveBtnRef = ref<HTMLButtonElement | null>(null);
const purchaseDate = ref(new Date().toISOString().slice(0, 10));
const chfPreview = ref<{ chfAmount: number; rate: number; dateUsed: string } | null>(null);
const isConverting = ref(false);

async function handleConvertToChf(applyToDraft = false) {
  const price = capture.draft.value.purchase_price;
  const curr = capture.draft.value.currency || 'CHF';
  if (!price || price <= 0 || curr === 'CHF') {
    chfPreview.value = null;
    return;
  }
  isConverting.value = true;
  try {
    const res = await convertToChf(price, curr, purchaseDate.value);
    chfPreview.value = res;
    if (applyToDraft && res) {
      capture.draft.value.purchase_price = res.chfAmount;
      capture.draft.value.currency = 'CHF';
      chfPreview.value = null;
    }
  } finally {
    isConverting.value = false;
  }
}

watch(
  () => [capture.draft.value.purchase_price, capture.draft.value.currency, purchaseDate.value],
  () => {
    handleConvertToChf(false);
  },
);

watch(
  () => [props.open, props.initialTab, props.initialUrl] as const,
  ([isOpen, tab, url]) => {
    if (!isOpen) return;
    if (tab) activeTab.value = tab;
    if (url) {
      activeTab.value = 'link';
      linkInput.value = url;
      capture.importFromLink(url);
    }
  },
  { immediate: true },
);

function switchTab(tab: CaptureTab) {
  triggerHaptic(8);
  activeTab.value = tab;
}

function handlePhotoSelect(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) {
    capture.processPhotoFile(file);
  }
}

function handleTagSelect(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) {
    capture.processCareTagFile(file);
  }
}

async function handleLinkFetch() {
  if (!linkInput.value.trim()) return;
  await capture.importFromLink(linkInput.value);
}

async function handleFallbackImagePaste() {
  if (!fallbackImageUrl.value.trim()) return;
  await capture.selectCandidateImage(fallbackImageUrl.value.trim(), false);
}

async function handleSave() {
  if (isSaving.value) return;
  isSaving.value = true;
  saveError.value = '';
  try {
    pulseTarget(saveBtnRef.value);
    const saved = await wardrobe.addItem(
      capture.draft.value,
      capture.originalBlob.value,
      capture.cutoutBlob.value,
    );
    emit('saved', saved.name);
    capture.resetCapture();
    linkInput.value = '';
    fallbackImageUrl.value = '';
    emit('close');
  } catch (err) {
    saveError.value =
      err instanceof Error
        ? err.message
        : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Failed to save piece to Supabase';
  } finally {
    isSaving.value = false;
  }
}

function handleClose() {
  triggerHaptic(6);
  emit('close');
}

const currencies: CurrencyCode[] = ['CHF', 'EUR', 'USD'];
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
    >
      <div
        class="stage-backdrop absolute inset-0"
        @click="handleClose"
      />

      <Motion
        layout-id="capture-morph"
        :transition="spring()"
        class="relative z-10 flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] bg-[#0E0E12] border border-white/10 shadow-2xl"
      >
        <!-- Header -->
        <div class="flex items-center justify-between border-b border-white/8 px-5 py-4">
          <div>
            <h2 class="text-base font-semibold tracking-tight text-white">Add to Wardrobe</h2>
            <p class="text-xs text-zinc-400">Studio capture, retailer link, or care-tag OCR</p>
          </div>
          <button
            type="button"
            @click="handleClose"
            aria-label="Close capture drawer"
            class="flex h-10 w-10 items-center justify-center rounded-full bg-[#17171E] text-zinc-300 hover:text-white"
          >
            <X class="h-4.5 w-4.5" />
          </button>
        </div>

        <!-- Hick's Law 3-Tab Segmented Switcher -->
        <div class="px-5 pt-4">
          <div class="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#17171E] p-1">
            <button
              v-for="tab in [
                { id: 'photo', label: 'Photo', icon: Camera },
                { id: 'link', label: 'Link', icon: Link2 },
                { id: 'tag', label: 'Scan Tag', icon: ScanBarcode },
              ] as const"
              :key="tab.id"
              type="button"
              @click="switchTab(tab.id)"
              class="relative flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-colors"
              :class="activeTab === tab.id ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'"
            >
              <Motion
                v-if="activeTab === tab.id"
                layout-id="capture-tab-pill"
                :transition="spring()"
                class="absolute inset-0 rounded-xl bg-[#0E0E12] ring-1 ring-white/12"
              />
              <span class="relative z-10 flex items-center gap-1.5">
                <BlurIconTransition :icon-key="`${tab.id}-${activeTab === tab.id}`">
                  <component
                    :is="tab.icon"
                    class="h-4 w-4"
                    :class="activeTab === tab.id ? 'text-[#FF6D2E]' : 'text-zinc-400'"
                  />
                </BlurIconTransition>
                {{ tab.label }}
              </span>
            </button>
          </div>
        </div>

        <!-- Scrollable Content -->
        <div class="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <!-- Tab 1: Photo -->
          <div v-if="activeTab === 'photo'" class="space-y-3">
            <label
              class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 bg-[#17171E]/70 px-4 py-6 text-center transition-colors hover:border-[#FF6D2E]/60"
            >
              <input
                type="file"
                accept="image/*"
                capture="environment"
                class="hidden"
                @change="handlePhotoSelect"
              />
              <div class="flex h-12 w-12 items-center justify-center rounded-full bg-[#FF6D2E]/15 text-[#FF6D2E]">
                <Camera class="h-5 w-5" />
              </div>
              <div class="text-sm font-medium text-white">Snap or Drop Garment Photo</div>
              <p class="text-xs text-zinc-400">
                Auto-downscales to 1024px WebP + parallel Vision tagging &amp; GPU studio cutout
              </p>
            </label>
          </div>

          <!-- Tab 2: Link -->
          <div v-else-if="activeTab === 'link'" class="space-y-3">
            <div class="flex gap-2">
              <input
                v-model="linkInput"
                type="url"
                placeholder="Paste Levi's, Uniqlo, Nike, Diesel, Nove25, Bluemint URL..."
                class="flex-1 rounded-2xl bg-[#17171E] px-4 py-3 text-sm text-white placeholder-zinc-500 ring-1 ring-white/10 focus:outline-none focus:ring-[#FF6D2E]"
                @keydown.enter="handleLinkFetch"
              />
              <button
                type="button"
                :disabled="capture.isProcessing.value"
                @click="handleLinkFetch"
                class="min-h-[48px] rounded-2xl bg-[#FF6D2E] px-4 text-sm font-semibold text-black disabled:opacity-50"
              >
                Fetch
              </button>
            </div>

            <div
              v-if="capture.fallbackHint.value"
              class="rounded-2xl bg-[#17171E] p-3 text-xs text-zinc-300 ring-1 ring-[#38BDF8]/30 space-y-2"
            >
              <p class="text-[#38BDF8] font-medium">{{ capture.fallbackHint.value }}</p>
              <div class="flex gap-2">
                <input
                  v-model="fallbackImageUrl"
                  type="url"
                  placeholder="https://.../product-studio.jpg"
                  class="flex-1 rounded-xl bg-[#0E0E12] px-3 py-2 text-xs text-white ring-1 ring-white/10"
                />
                <button
                  type="button"
                  @click="handleFallbackImagePaste"
                  class="rounded-xl bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/15"
                >
                  Mirror
                </button>
              </div>
            </div>

            <CandidatePicker
              :candidates="capture.candidateImages.value"
              :selected-url="capture.selectedCandidateUrl.value"
              @select="(url) => capture.selectCandidateImage(url, false)"
            />
          </div>

          <!-- Tab 3: Scan Care Tag -->
          <div v-else class="space-y-3">
            <label
              class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 bg-[#17171E]/70 px-4 py-6 text-center transition-colors hover:border-[#38BDF8]/60"
            >
              <input
                type="file"
                accept="image/*"
                capture="environment"
                class="hidden"
                @change="handleTagSelect"
              />
              <div class="flex h-12 w-12 items-center justify-center rounded-full bg-[#38BDF8]/15 text-[#38BDF8]">
                <ScanBarcode class="h-5 w-5" />
              </div>
              <div class="text-sm font-medium text-white">Scan Inner Care Label or Hangtag</div>
              <p class="text-xs text-zinc-400">
                Parses Levi's PC9, Uniqlo 6-digit, Nike style-color, Diesel article codes &amp; exact fibers
              </p>
            </label>

            <div
              v-if="capture.ocrSummary.value"
              class="rounded-2xl bg-[#17171E] p-3.5 ring-1 ring-white/10 space-y-2"
            >
              <div class="flex flex-wrap items-center gap-2">
                <span
                  v-if="capture.ocrSummary.value.brand"
                  class="rounded-full bg-[#FF6D2E]/20 px-2.5 py-1 text-xs font-semibold text-[#FF6D2E]"
                >
                  {{ capture.ocrSummary.value.brand }}
                </span>
                <span
                  v-if="capture.ocrSummary.value.sku_code"
                  class="rounded-full bg-[#38BDF8]/15 px-2.5 py-1 font-mono text-xs text-[#38BDF8]"
                >
                  SKU {{ capture.ocrSummary.value.sku_code }}
                </span>
              </div>
              <p
                v-if="capture.ocrSummary.value.care_composition"
                class="text-xs text-zinc-300"
              >
                Fiber blend: <span class="text-white">{{ capture.ocrSummary.value.care_composition }}</span>
              </p>
            </div>

            <CandidatePicker
              :candidates="capture.candidateImages.value"
              :selected-url="capture.selectedCandidateUrl.value"
              @select="(url) => capture.selectCandidateImage(url, false)"
            />
          </div>

          <!-- Status / Error Banner -->
          <div
            v-if="capture.statusMessage.value || capture.errorMessage.value"
            class="flex items-center justify-between rounded-xl px-3.5 py-2 text-xs"
            :class="
              capture.errorMessage.value
                ? 'bg-red-500/10 text-red-300 ring-1 ring-red-500/30'
                : 'bg-[#17171E] text-zinc-300'
            "
          >
            <span class="flex items-center gap-2">
              <Loader2
                v-if="capture.isProcessing.value || capture.isCuttingOut.value"
                class="h-3.5 w-3.5 animate-spin text-[#FF6D2E]"
              />
              <Sparkles v-else class="h-3.5 w-3.5 text-[#38BDF8]" />
              {{ capture.errorMessage.value || capture.statusMessage.value }}
            </span>
          </div>

          <!-- Preview Stage with Reveal-with-Mask Cutout -->
          <div
            v-if="capture.previewUrl.value"
            class="relative overflow-hidden rounded-3xl bg-[#000000] p-4 ring-1 ring-white/10"
          >
            <div class="relative mx-auto flex h-52 w-full items-center justify-center">
              <img
                :src="capture.previewUrl.value"
                alt="Garment preview"
                class="max-h-full max-w-full object-contain transition-opacity duration-300"
                :class="capture.cutoutReady.value ? 'opacity-20 blur-sm' : 'opacity-100'"
              />
              <Motion
                v-if="capture.cutoutReady.value && capture.cutoutPreviewUrl.value"
                :initial="M3_MASK_INITIAL"
                :animate="M3_MASK_VISIBLE"
                :transition="maskTransition()"
                class="absolute inset-0 flex items-center justify-center"
              >
                <img
                  :src="capture.cutoutPreviewUrl.value"
                  alt="Studio cutout"
                  class="max-h-full max-w-full object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.9)]"
                />
              </Motion>
            </div>

            <div class="mt-3 flex items-center justify-between">
              <span class="text-[11px] uppercase tracking-wider text-zinc-400">
                {{ capture.cutoutReady.value ? 'Studio Cutout Active' : 'Original Preview' }}
              </span>
              <button
                v-if="!capture.cutoutReady.value && capture.originalBlob.value"
                type="button"
                :disabled="capture.isCuttingOut.value"
                @click="capture.runCutoutOnCurrent"
                class="inline-flex items-center gap-1.5 rounded-full bg-[#17171E] px-3 py-1.5 text-xs font-medium text-white ring-1 ring-white/10 hover:ring-[#FF6D2E]/50"
              >
                <Wand2 class="h-3.5 w-3.5 text-[#FF6D2E]" />
                {{ capture.isCuttingOut.value ? 'Removing BG...' : 'Strip Background' }}
              </button>
            </div>
          </div>

          <!-- Core Item Details -->
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label class="space-y-1">
              <span class="text-xs text-zinc-400">Piece Name</span>
              <input
                v-model="capture.draft.value.name"
                type="text"
                placeholder="e.g. Heavyweight Merino Crew"
                class="w-full rounded-xl bg-[#17171E] px-3.5 py-2.5 text-sm text-white ring-1 ring-white/10 focus:outline-none focus:ring-[#FF6D2E]"
              />
            </label>

            <label class="space-y-1">
              <span class="text-xs text-zinc-400">Category</span>
              <select
                v-model="capture.draft.value.category"
                class="w-full rounded-xl bg-[#17171E] px-3.5 py-2.5 text-sm text-white capitalize ring-1 ring-white/10 focus:outline-none focus:ring-[#FF6D2E]"
              >
                <option v-for="cat in WARDROBE_CATEGORIES" :key="cat" :value="cat">
                  {{ cat }}
                </option>
              </select>
            </label>

            <label class="space-y-1">
              <span class="text-xs text-zinc-400">Primary Color &amp; Metal Tone</span>
              <div class="flex items-center gap-2">
                <input
                  v-model="capture.draft.value.primary_hex"
                  type="color"
                  class="h-10 w-12 cursor-pointer rounded-xl border border-white/15 bg-[#17171E] p-1"
                />
                <select
                  v-model="capture.draft.value.metal_tone"
                  class="flex-1 rounded-xl bg-[#17171E] px-3 py-2.5 text-sm text-white capitalize ring-1 ring-white/10"
                >
                  <option v-for="tone in METAL_TONES" :key="tone" :value="tone">
                    {{ tone.replace('_', ' ') }}
                  </option>
                </select>
              </div>
            </label>

            <label class="space-y-1">
              <span class="text-xs text-zinc-400">Formality ({{ capture.draft.value.formality }}/5)</span>
              <input
                v-model.number="capture.draft.value.formality"
                type="range"
                min="1"
                max="5"
                class="mt-2 w-full accent-[#FF6D2E]"
              />
            </label>
          </div>

          <!-- Collapsible Commercial Metadata Strip (Powers CPW Analytics) -->
          <div class="rounded-2xl bg-[#17171E] ring-1 ring-white/10">
            <button
              type="button"
              @click="metadataOpen = !metadataOpen"
              class="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-medium text-zinc-200"
            >
              <span>Commercial Metadata (Brand, SKU, Price &amp; CPW)</span>
              <component :is="metadataOpen ? ChevronUp : ChevronDown" class="h-4 w-4 text-zinc-400" />
            </button>

            <div v-if="metadataOpen" class="grid grid-cols-2 gap-3 border-t border-white/8 p-4">
              <label class="space-y-1">
                <span class="text-[11px] text-zinc-400">Brand</span>
                <input
                  v-model="capture.draft.value.brand"
                  type="text"
                  placeholder="Levi's, Uniqlo..."
                  class="w-full rounded-xl bg-[#0E0E12] px-3 py-2 text-xs text-white ring-1 ring-white/10"
                />
              </label>

              <label class="space-y-1">
                <span class="text-[11px] text-zinc-400">SKU / Article Code</span>
                <input
                  v-model="capture.draft.value.sku_code"
                  type="text"
                  placeholder="00505-4886"
                  class="w-full rounded-xl bg-[#0E0E12] px-3 py-2 font-mono text-xs text-white ring-1 ring-white/10"
                />
              </label>

              <label class="space-y-1">
                <span class="text-[11px] text-zinc-400">Purchase Price</span>
                <input
                  v-model.number="capture.draft.value.purchase_price"
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="149.00"
                  class="w-full rounded-xl bg-[#0E0E12] px-3 py-2 text-xs text-white ring-1 ring-white/10"
                />
              </label>

              <label class="space-y-1">
                <span class="text-[11px] text-zinc-400">Currency</span>
                <select
                  v-model="capture.draft.value.currency"
                  class="w-full rounded-xl bg-[#0E0E12] px-3 py-2 text-xs text-white ring-1 ring-white/10"
                >
                  <option v-for="curr in currencies" :key="curr" :value="curr">{{ curr }}</option>
                </select>
              </label>

              <label class="space-y-1">
                <span class="text-[11px] text-zinc-400">Purchase / Entry Date</span>
                <input
                  v-model="purchaseDate"
                  type="date"
                  class="w-full rounded-xl bg-[#0E0E12] px-3 py-2 text-xs text-white ring-1 ring-white/10"
                />
              </label>

              <div v-if="chfPreview" class="col-span-2 flex items-center justify-between rounded-xl bg-[#0E0E12] px-3 py-2 text-xs ring-1 ring-[#38BDF8]/30">
                <span class="text-[#38BDF8]">
                  ≈ <strong>CHF {{ chfPreview.chfAmount.toFixed(2) }}</strong>
                  <span class="text-zinc-400"> (rate {{ chfPreview.rate }} on {{ chfPreview.dateUsed }})</span>
                </span>
                <button
                  type="button"
                  :disabled="isConverting"
                  @click="handleConvertToChf(true)"
                  class="rounded-lg bg-[#38BDF8] px-2.5 py-1 text-[11px] font-semibold text-black"
                >
                  Apply CHF
                </button>
              </div>

              <label class="col-span-2 space-y-1">
                <span class="text-[11px] text-zinc-400">Source URL</span>
                <input
                  v-model="capture.draft.value.source_url"
                  type="url"
                  placeholder="https://..."
                  class="w-full rounded-xl bg-[#0E0E12] px-3 py-2 text-xs text-white ring-1 ring-white/10"
                />
              </label>
            </div>
          </div>
        </div>

        <!-- Footer CTA -->
        <div class="border-t border-white/8 px-5 py-4 space-y-2.5">
          <p
            v-if="saveError"
            class="rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-300 ring-1 ring-red-500/30"
          >
            {{ saveError }}
          </p>
          <button
            ref="saveBtnRef"
            type="button"
            :disabled="isSaving"
            @click="handleSave"
            class="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#FF6D2E] text-sm font-semibold text-black transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            <Loader2 v-if="isSaving" class="h-4 w-4 animate-spin" />
            <span>{{ isSaving ? 'Saving to Wardrobe...' : 'Save Piece to Atelier' }}</span>
          </button>
        </div>
      </Motion>
    </div>
  </Teleport>
</template>
