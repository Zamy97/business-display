import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { DealMedia, ShopConfig, SUNSPIRE_DEFAULTS } from '../../core/models/shop-config';
import { ShopService } from '../../core/services/shop.service';

@Component({
  selector: 'app-manage',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './manage.component.html',
  styleUrl: './manage.component.scss',
})
export class ManageComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly shops = inject(ShopService);
  private sub?: Subscription;

  shopId = 'sunspire';
  shop = signal<ShopConfig>(structuredClone(SUNSPIRE_DEFAULTS));
  pin = '';
  unlocked = signal(false);
  busy = signal(false);
  message = signal('');
  caption = '';
  showSetup = false;
  draft = structuredClone(SUNSPIRE_DEFAULTS);

  ngOnInit(): void {
    this.sub = this.route.paramMap.subscribe((params) => {
      this.shopId = (params.get('shopId') || 'sunspire').toLowerCase();
      this.reload();
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  reload(): void {
    this.shops.getShopState(this.shopId).subscribe({
      next: (res) => {
        this.shop.set(res.shop);
        this.draft = structuredClone(res.shop);
        if (res.authed) this.unlocked.set(true);
      },
      error: () => this.message.set('Could not load shop'),
    });
  }

  login(): void {
    this.busy.set(true);
    this.message.set('');
    this.shops.login(this.shopId, this.pin).subscribe({
      next: () => {
        this.unlocked.set(true);
        this.pin = '';
        this.busy.set(false);
        this.message.set('Unlocked');
        this.reload();
      },
      error: (err) => {
        this.busy.set(false);
        this.message.set(err?.error?.error || 'Wrong PIN');
      },
    });
  }

  logout(): void {
    this.shops.logout(this.shopId).subscribe({
      next: () => {
        this.unlocked.set(false);
        this.message.set('Locked');
      },
    });
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.busy.set(true);
    this.message.set('Uploading…');
    this.shops.uploadMedia(this.shopId, file, { caption: this.caption, activate: true }).subscribe({
      next: (shop) => {
        this.shop.set(shop);
        this.caption = '';
        this.busy.set(false);
        this.message.set('Deal image is live');
        input.value = '';
      },
      error: (err) => {
        this.busy.set(false);
        this.message.set(err?.error?.error || 'Upload failed');
        input.value = '';
      },
    });
  }

  activate(item: DealMedia): void {
    const media = this.shop().media.map((m) => ({ ...m, active: m.id === item.id }));
    this.savePatch({ media });
  }

  activateAll(): void {
    const media = this.shop().media.map((m) => ({ ...m, active: true }));
    this.savePatch({ media });
  }

  remove(item: DealMedia): void {
    if (!confirm('Delete this deal image?')) return;
    this.busy.set(true);
    this.shops.deleteMedia(this.shopId, item.id).subscribe({
      next: (shop) => {
        this.shop.set(shop);
        this.busy.set(false);
        this.message.set('Deleted');
      },
      error: (err) => {
        this.busy.set(false);
        this.message.set(err?.error?.error || 'Delete failed');
      },
    });
  }

  saveSetup(): void {
    const s = this.draft;
    this.savePatch({
      name: s.name,
      tagline: s.tagline,
      address: s.address,
      phone: s.phone,
      openWeatherApiKey: s.openWeatherApiKey,
      weatherUnits: s.weatherUnits,
      prayerMethod: s.prayerMethod,
      asr: s.asr,
      prayerShowSunrise: s.prayerShowSunrise,
      rotateSeconds: s.rotateSeconds,
      coords: s.coords,
      modules: s.modules,
    });
  }

  private savePatch(patch: Partial<ShopConfig>): void {
    this.busy.set(true);
    this.shops.patchShop(this.shopId, patch).subscribe({
      next: (shop) => {
        this.shop.set(shop);
        this.draft = structuredClone(shop);
        this.unlocked.set(true);
        this.busy.set(false);
        this.message.set('Saved');
      },
      error: (err) => {
        this.busy.set(false);
        if (err?.status === 401) {
          this.unlocked.set(false);
          this.message.set('Enter PIN to manage deals');
        } else {
          this.message.set(err?.error?.error || 'Save failed');
        }
      },
    });
  }
}
