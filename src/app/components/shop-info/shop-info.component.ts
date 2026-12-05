import { Component, Input } from '@angular/core';
import { HoursLine } from '../../core/models/shop-config';

@Component({
  selector: 'app-shop-info',
  standalone: true,
  templateUrl: './shop-info.component.html',
  styleUrl: './shop-info.component.scss',
})
export class ShopInfoComponent {
  @Input() name = '';
  @Input() tagline = '';
  @Input() address = '';
  @Input() phone = '';
  @Input() hours: HoursLine[] = [];
  @Input() googleReviewUrl = '';
  @Input() instagramHandle = '';
  @Input() showHours = true;
  @Input() showSocial = true;

  get cleanHandle(): string {
    return String(this.instagramHandle || '')
      .trim()
      .replace(/^@+/, '');
  }

  get instagramUrl(): string {
    const handle = this.cleanHandle;
    return handle ? `https://instagram.com/${encodeURIComponent(handle)}` : '';
  }

  get reviewQrSrc(): string {
    const url = String(this.googleReviewUrl || '').trim();
    if (!url) return '';
    return `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=10&color=0b0907&bgcolor=fff7e8&data=${encodeURIComponent(url)}`;
  }

  get hasHours(): boolean {
    return this.showHours && (this.hours || []).some((h) => h.label || h.value);
  }

  get hasSocial(): boolean {
    return this.showSocial && !!(this.reviewQrSrc || this.cleanHandle);
  }
}
