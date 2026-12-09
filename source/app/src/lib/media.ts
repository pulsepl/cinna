import { useEffect, useState } from 'react';
import { sb } from './supabase';
import { api } from './api';
import type { Account } from './types';

export const MEDIA_BUCKET = 'profile-media';
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

/**
 * Re-draws a photo in the browser before upload: resizes it, and in doing so strips every piece of
 * embedded metadata (EXIF, including GPS location). The original file never leaves the device.
 */
export async function prepareImage(file: File, maxW: number, maxH: number): Promise<Blob> {
  if (!ACCEPTED.includes(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) throw new Error('Choose a JPEG, PNG, WebP or HEIC photo.');
  if (file.size > 20 * 1024 * 1024) throw new Error('That photo is over 20 MB. Choose a smaller one.');
  const source = await decode(file);
  const scale = Math.min(1, maxW / source.width, maxH / source.height);
  const w = Math.max(1, Math.round(source.width * scale));
  const h = Math.max(1, Math.round(source.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d')!.drawImage(source.image, 0, 0, w, h);
  source.done();
  const toBlob = (type: string, q: number) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, q));
  // Browsers that can't encode WebP (older Safari) silently return PNG, so check the type we got.
  let blob = await toBlob('image/webp', 0.86);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg', 0.88);
  if (!blob) throw new Error('That photo couldn’t be processed.');
  if (blob.size > 5 * 1024 * 1024) throw new Error('That photo is still too large after resizing.');
  return blob;
}

/** Decodes a photo, honouring its orientation, with fallbacks for browsers (Safari, HEIC) that need them. */
async function decode(file: File): Promise<{ image: CanvasImageSource; width: number; height: number; done: () => void }> {
  for (const attempt of [() => createImageBitmap(file, { imageOrientation: 'from-image' }), () => createImageBitmap(file)]) {
    try { const b = await attempt(); return { image: b, width: b.width, height: b.height, done: () => b.close() }; } catch { /* try the next way */ }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error('This browser can’t read that photo. Try a JPEG or PNG.'); }
  return { image: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
}

/** Uploads a new profile photo or cover, points the profile at it, then removes the old file. */
export async function uploadProfileImage(account: Account, kind: 'avatar' | 'cover', file: File): Promise<Account> {
  const blob = await prepareImage(file, kind === 'avatar' ? 800 : 2000, kind === 'avatar' ? 800 : 1000);
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${account.id}/${kind}-${Date.now().toString(36)}.${ext}`;
  const { error } = await sb().storage.from(MEDIA_BUCKET).upload(path, blob, { contentType: blob.type, upsert: false, cacheControl: '3600' });
  if (error) throw new Error(/not found|bucket/i.test(error.message) ? 'Photo uploads aren’t available yet.' : 'The photo didn’t upload. Please try again.');
  const old = kind === 'avatar' ? account.avatar_path : account.cover_path;
  const updated = await api.updateProfile(kind === 'avatar' ? { avatar_path: path } : { cover_path: path });
  if (old) await sb().storage.from(MEDIA_BUCKET).remove([old]);
  signedCache.delete(old ?? '');
  return updated;
}

export async function removeProfileImage(account: Account, kind: 'avatar' | 'cover'): Promise<Account> {
  const old = kind === 'avatar' ? account.avatar_path : account.cover_path;
  const updated = await api.updateProfile(kind === 'avatar' ? { avatar_path: null } : { cover_path: null });
  if (old) await sb().storage.from(MEDIA_BUCKET).remove([old]);
  return updated;
}

/** Deletes every file the person has uploaded. Used before account deletion. */
export async function removeAllMedia(userId: string): Promise<void> {
  const { data } = await sb().storage.from(MEDIA_BUCKET).list(userId, { limit: 100 });
  if (data?.length) await sb().storage.from(MEDIA_BUCKET).remove(data.map((f) => `${userId}/${f.name}`));
}

// Photos are private files; viewers get short-lived signed links, issued only if the database
// allows them to see that profile.
const signedCache = new Map<string, { url: string; until: number }>();
export function useSignedUrl(path: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() => (path && signedCache.get(path)?.url) || null);
  useEffect(() => {
    let live = true;
    if (!path) { setUrl(null); return; }
    const hit = signedCache.get(path);
    if (hit && hit.until > Date.now()) { setUrl(hit.url); return; }
    sb().storage.from(MEDIA_BUCKET).createSignedUrl(path, 3600).then(({ data }) => {
      if (!live || !data?.signedUrl) return;
      signedCache.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 });
      setUrl(data.signedUrl);
    });
    return () => { live = false; };
  }, [path]);
  return url;
}
