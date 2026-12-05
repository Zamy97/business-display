import { Component, Input, OnChanges, OnDestroy } from '@angular/core';
import { DealMedia } from '../../core/models/shop-config';

@Component({
  selector: 'app-promo',
  standalone: true,
  template: `
    <section class="promo">
      @if (current; as deal) {
        <img class="deal-image" [src]="deal.url" [alt]="deal.caption || 'Current deal'" />
        @if (deal.caption) {
          <div class="caption">{{ deal.caption }}</div>
        }
      } @else {
        <div class="empty">
          <div class="brand">{{ shopName || 'Business Display' }}</div>
          <p>Upload today’s deal from the manage page.</p>
        </div>
      }
    </section>
  `,
  styleUrl: './promo.component.scss',
})
export class PromoComponent implements OnChanges, OnDestroy {
  @Input() media: DealMedia[] = [];
  @Input() rotateSeconds = 20;
  @Input() shopName = '';

  current: DealMedia | null = null;
  private index = 0;
  private timer?: number;

  ngOnChanges(): void {
    this.resetRotation();
  }

  ngOnDestroy(): void {
    if (this.timer) window.clearInterval(this.timer);
  }

  private resetRotation(): void {
    if (this.timer) window.clearInterval(this.timer);
    const active = (this.media || []).filter((m) => m.active && m.url);
    const pool = active.length ? active : (this.media || []).filter((m) => m.url);
    this.index = 0;
    this.current = pool[0] || null;
    if (pool.length > 1 && this.rotateSeconds > 0) {
      this.timer = window.setInterval(() => {
        this.index = (this.index + 1) % pool.length;
        this.current = pool[this.index];
      }, Math.max(5, this.rotateSeconds) * 1000);
    }
  }
}
