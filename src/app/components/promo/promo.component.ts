import { Component, Input, OnChanges, OnDestroy } from '@angular/core';
import { DealMedia } from '../../core/models/shop-config';

function isLiveNow(item: DealMedia, nowMs: number): boolean {
  if (item.startsAt) {
    const start = Date.parse(item.startsAt);
    if (!Number.isNaN(start) && nowMs < start) return false;
  }
  if (item.endsAt) {
    const end = Date.parse(item.endsAt);
    if (!Number.isNaN(end) && nowMs > end) return false;
  }
  return true;
}

@Component({
  selector: 'app-promo',
  standalone: true,
  template: `
    <section class="promo">
      @if (current; as deal) {
        <img class="deal-fill" [src]="deal.url" alt="" aria-hidden="true" />
        <img class="deal-image" [src]="deal.url" [alt]="deal.caption || 'Current deal'" />
        @if (deal.caption) {
          <div class="caption">{{ deal.caption }}</div>
        }
      } @else {
        <div class="empty">
          @if (defaultLogoUrl) {
            <img class="default-logo" [src]="defaultLogoUrl" [alt]="shopName || 'Shop logo'" />
          }
          <div class="brand">{{ shopName || 'Business Display' }}</div>
          @if (tagline) {
            <p class="tagline">{{ tagline }}</p>
          }
        </div>
      }
    </section>
  `,
  styleUrl: './promo.component.scss',
})
export class PromoComponent implements OnChanges, OnDestroy {
  @Input() media: DealMedia[] = [];
  @Input() rotateSeconds = 0;
  @Input() shopId = '';
  @Input() shopName = '';
  @Input() tagline = '';

  get defaultLogoUrl(): string {
    return this.shopId === 'sunspire' ? '/brand/sunspire-logo.png' : '';
  }

  current: DealMedia | null = null;
  private index = 0;
  private rotateTimer?: number;
  private scheduleTimer?: number;
  private pool: DealMedia[] = [];

  ngOnChanges(): void {
    this.resetRotation();
  }

  ngOnDestroy(): void {
    this.clearTimers();
  }

  private clearTimers(): void {
    if (this.rotateTimer) window.clearInterval(this.rotateTimer);
    if (this.scheduleTimer) window.clearInterval(this.scheduleTimer);
    this.rotateTimer = undefined;
    this.scheduleTimer = undefined;
  }

  private livePool(nowMs = Date.now()): DealMedia[] {
    // Only deals you turned on (Activate / Show only / Post). No silent fallback to every upload.
    return (this.media || []).filter((m) => m.active && m.url && isLiveNow(m, nowMs));
  }

  private resetRotation(): void {
    this.clearTimers();
    this.pool = this.livePool();
    this.index = 0;
    this.current = this.pool[0] || null;

    if (this.pool.length > 1 && this.rotateSeconds > 0) {
      this.rotateTimer = window.setInterval(() => {
        this.index = (this.index + 1) % this.pool.length;
        this.current = this.pool[this.index];
      }, Math.max(5, this.rotateSeconds) * 1000);
    }

    // Re-evaluate start/end windows so deals flip on without waiting for a full reload.
    this.scheduleTimer = window.setInterval(() => {
      const next = this.livePool();
      const same =
        next.length === this.pool.length && next.every((item, i) => item.id === this.pool[i]?.id);
      if (!same) {
        this.pool = next;
        this.index = 0;
        this.current = this.pool[0] || null;
        if (this.rotateTimer) {
          window.clearInterval(this.rotateTimer);
          this.rotateTimer = undefined;
        }
        if (this.pool.length > 1 && this.rotateSeconds > 0) {
          this.rotateTimer = window.setInterval(() => {
            this.index = (this.index + 1) % this.pool.length;
            this.current = this.pool[this.index];
          }, Math.max(5, this.rotateSeconds) * 1000);
        }
      }
    }, 5000);
  }
}
