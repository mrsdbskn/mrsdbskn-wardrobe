import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

interface CachedSignedUrl {
  url: string;
  expiresAt: number;
}

const signedUrlCache = new Map<string, CachedSignedUrl>();
const SIGNED_URL_TTL_SECONDS = 3600;
const CACHE_BUFFER_MS = 60_000;

export async function resolveWardrobeImageUrl(path: string | null | undefined): Promise<string> {
  if (!path) return '';
  if (path.startsWith('data:') || path.startsWith('blob:') || path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  if (!supabase) return path;

  const now = Date.now();
  const cached = signedUrlCache.get(path);
  if (cached && cached.expiresAt > now) {
    return cached.url;
  }

  const { data, error } = await supabase.storage
    .from('wardrobe-images')
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);

  if (error || !data?.signedUrl) {
    return '';
  }

  signedUrlCache.set(path, {
    url: data.signedUrl,
    expiresAt: now + SIGNED_URL_TTL_SECONDS * 1000 - CACHE_BUFFER_MS,
  });

  return data.signedUrl;
}

export async function uploadWardrobeBlob(
  userId: string,
  blob: Blob,
  suffix: 'original' | 'cutout',
): Promise<string> {
  if (!supabase) {
    return await blobToDataUrl(blob);
  }
  const ext = blob.type === 'image/png' ? 'png' : 'webp';
  const filePath = `${userId}/${crypto.randomUUID()}_${suffix}.${ext}`;
  const { error } = await supabase.storage.from('wardrobe-images').upload(filePath, blob, {
    contentType: blob.type || 'image/webp',
    upsert: false,
  });
  if (error) {
    throw error;
  }
  return filePath;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read blob'));
    reader.readAsDataURL(blob);
  });
}

export function blobToBase64(blob: Blob): Promise<string> {
  return blobToDataUrl(blob).then((dataUrl) => {
    const comma = dataUrl.indexOf(',');
    return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  });
}
