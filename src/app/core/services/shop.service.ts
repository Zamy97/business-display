import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, map, of, tap, catchError, from, switchMap, timeout, TimeoutError } from 'rxjs';
import { ShopConfig, SUNSPIRE_DEFAULTS } from '../models/shop-config';

type ShopResponse = { shop: ShopConfig; authed?: boolean };

/** Keep JSON+base64 under Vercel’s ~4.5MB function body limit. */
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.82;

@Injectable({ providedIn: 'root' })
export class ShopService {
  private readonly http = inject(HttpClient);
  private cache = new Map<string, ShopConfig>();

  getShop(shopId: string): Observable<ShopConfig> {
    return this.getShopState(shopId).pipe(map((res) => res.shop));
  }

  getShopState(shopId: string): Observable<ShopResponse> {
    const id = shopId.toLowerCase();
    return this.http.get<ShopResponse>(`/api/shops/${id}`).pipe(
      tap((res) => this.cache.set(id, res.shop)),
      catchError(() =>
        of({ shop: this.cache.get(id) || this.fallback(id), authed: false })
      )
    );
  }

  login(shopId: string, pin: string): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>(`/api/shops/${shopId}/login`, { pin });
  }

  logout(shopId: string): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`/api/shops/${shopId}/login`);
  }

  patchShop(shopId: string, patch: Partial<ShopConfig>): Observable<ShopConfig> {
    const id = shopId.toLowerCase();
    return this.http.patch<ShopResponse>(`/api/shops/${id}`, patch).pipe(
      tap((res) => this.cache.set(id, res.shop)),
      map((res) => res.shop)
    );
  }

  uploadMedia(
    shopId: string,
    file: File,
    opts: {
      caption?: string;
      activate?: boolean;
      startsAt?: string;
      endsAt?: string;
      replaceId?: string;
    } = {}
  ): Observable<ShopConfig> {
    return from(prepareImageForUpload(file)).pipe(
      switchMap((prepared) =>
        this.http.post<ShopResponse>(`/api/shops/${shopId}/media`, {
          filename: prepared.filename,
          contentType: prepared.contentType,
          dataBase64: prepared.dataBase64,
          caption: opts.caption || '',
          activate: opts.activate !== false,
          startsAt: opts.startsAt || undefined,
          endsAt: opts.endsAt || undefined,
          replaceId: opts.replaceId || undefined,
        })
      ),
      timeout(60000),
      tap((res) => this.cache.set(shopId.toLowerCase(), res.shop)),
      map((res) => res.shop),
      catchError((err) => {
        throw new Error(uploadErrorMessage(err));
      })
    );
  }

  deleteMedia(shopId: string, fileId: string): Observable<ShopConfig> {
    return this.http
      .delete<ShopResponse>(`/api/shops/${shopId}/media/${encodeURIComponent(fileId)}`)
      .pipe(map((res) => res.shop));
  }

  private fallback(id: string): ShopConfig {
    if (id === 'sunspire') return structuredClone(SUNSPIRE_DEFAULTS);
    return { ...structuredClone(SUNSPIRE_DEFAULTS), id, name: id };
  }
}

function uploadErrorMessage(err: unknown): string {
  if (err instanceof TimeoutError) {
    return 'Upload timed out — try a smaller photo';
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 413) {
      return 'Photo is too large for the server — try again (we’ll shrink it more)';
    }
    if (err.status === 401) return 'PIN login expired — unlock again';
    const api = (err.error && (err.error.error || err.error.message)) as string | undefined;
    if (api) return api;
    if (err.status === 0) return 'Network error — check Wi‑Fi and try again';
    return `Upload failed (${err.status})`;
  }
  if (err instanceof Error && err.message) return err.message;
  return 'Could not post deal';
}

async function prepareImageForUpload(file: File): Promise<{
  filename: string;
  contentType: string;
  dataBase64: string;
}> {
  const blob = await compressImage(file);
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error('Photo is still too large after shrinking — pick a smaller image');
  }
  const dataBase64 = await blobToBase64(blob);
  const baseName = (file.name || 'deal').replace(/\.[^.]+$/, '') || 'deal';
  return {
    filename: `${baseName}.jpg`,
    contentType: 'image/jpeg',
    dataBase64,
  };
}

async function compressImage(file: File): Promise<Blob> {
  const img = await loadImage(file);
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not process image');
    ctx.drawImage(img, 0, 0, width, height);

    let quality = JPEG_QUALITY;
    let blob = await canvasToJpeg(canvas, quality);
    while (blob.size > MAX_UPLOAD_BYTES && quality > 0.45) {
      quality -= 0.1;
      blob = await canvasToJpeg(canvas, quality);
    }
    return blob;
  } finally {
    img.src = '';
  }
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image — try JPG or PNG'));
    };
    img.src = url;
  });
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Could not compress image'));
        else resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.readAsDataURL(blob);
  });
}
