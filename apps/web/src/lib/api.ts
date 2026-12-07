import type {
  AnalyzedItemMetadata,
  AnalyzeItemRequest,
  ImportUrlRequest,
  ImportUrlResponse,
  ProxyImageRequest,
  ScanTagRequest,
  ScanTagResponse,
  StyleOutfitRequest,
  StyleOutfitResponse,
} from '@atelier/shared';
import { supabase } from './supabase';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export const isApiConfigured = Boolean(API_BASE);

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function apiPostJson<TReq, TRes>(path: string, body: TReq): Promise<TRes> {
  if (!API_BASE) {
    throw new Error('Stylist API URL is not configured (VITE_API_BASE_URL).');
  }
  const token = await getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errPayload = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errPayload?.error || `API request failed (${res.status})`);
  }

  return (await res.json()) as TRes;
}

export async function analyzeItemImage(
  payload: AnalyzeItemRequest,
): Promise<{ item: Partial<AnalyzedItemMetadata> }> {
  return apiPostJson<AnalyzeItemRequest, { item: Partial<AnalyzedItemMetadata> }>(
    '/api/analyze-item',
    payload,
  );
}

export async function importProductUrl(payload: ImportUrlRequest): Promise<ImportUrlResponse> {
  return apiPostJson<ImportUrlRequest, ImportUrlResponse>('/api/import-url', payload);
}

export async function scanCareTag(payload: ScanTagRequest): Promise<ScanTagResponse> {
  return apiPostJson<ScanTagRequest, ScanTagResponse>('/api/scan-tag', payload);
}

export async function proxyExternalImage(payload: ProxyImageRequest): Promise<Blob> {
  if (!API_BASE) {
    throw new Error('Stylist API URL is not configured (VITE_API_BASE_URL).');
  }
  const token = await getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}/api/proxy-image`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errPayload = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errPayload?.error || `Image proxy failed (${res.status})`);
  }

  return await res.blob();
}

export async function requestStyledOutfit(
  payload: StyleOutfitRequest,
): Promise<StyleOutfitResponse> {
  return apiPostJson<StyleOutfitRequest, StyleOutfitResponse>('/api/style-outfit', payload);
}
