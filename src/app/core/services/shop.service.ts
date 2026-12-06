import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, of, tap, catchError } from 'rxjs';
import { ShopConfig, SUNSPIRE_DEFAULTS } from '../models/shop-config';

type ShopResponse = { shop: ShopConfig; authed?: boolean };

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
    return new Observable((subscriber) => {
      const reader = new FileReader();
      reader.onerror = () => subscriber.error(new Error('Could not read file'));
      reader.onload = () => {
        const result = String(reader.result || '');
        const dataBase64 = result.includes(',') ? result.split(',')[1] : result;
        this.http
          .post<ShopResponse>(`/api/shops/${shopId}/media`, {
            filename: file.name,
            contentType: file.type || 'image/jpeg',
            dataBase64,
            caption: opts.caption || '',
            activate: opts.activate !== false,
            startsAt: opts.startsAt || undefined,
            endsAt: opts.endsAt || undefined,
            replaceId: opts.replaceId || undefined,
          })
          .subscribe({
            next: (res) => {
              subscriber.next(res.shop);
              subscriber.complete();
            },
            error: (err) => subscriber.error(err),
          });
      };
      reader.readAsDataURL(file);
    });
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
