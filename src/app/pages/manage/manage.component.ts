import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { DealMedia, ShopConfig, SUNSPIRE_DEFAULTS } from '../../core/models/shop-config';
import { ShopService } from '../../core/services/shop.service';

type ManageTab = 'deals' | 'shop' | 'screen';

function toLocalInput(iso?: string): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(value: string): string | undefined {
  const trimmed = (value || '').trim();
  if (!trimmed) return undefined;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return undefined;
  return new Date(ms).toISOString();
}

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
  uploadStartsAt = '';
  uploadEndsAt = '';
  showUploadTimes = false;
  rotateSecondsDraft = 20;
  tab: ManageTab = 'deals';
  expandedDealId = '';
  draft = structuredClone(SUNSPIRE_DEFAULTS);
  editDraft: Record<string, { caption: string; startsAt: string; endsAt: string }> = {};

  ngOnInit(): void {
    this.sub = this.route.paramMap.subscribe((params) => {
      this.shopId = (params.get('shopId') || 'sunspire').toLowerCase();
      this.reload();
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  setTab(next: ManageTab): void {
    this.tab = next;
  }

  toggleDealEdit(id: string): void {
    this.expandedDealId = this.expandedDealId === id ? '' : id;
  }

  reload(): void {
    this.shops.getShopState(this.shopId).subscribe({
      next: (res) => {
        this.shop.set(res.shop);
        this.draft = this.normalizeDraft(res.shop);
        this.rotateSecondsDraft = res.shop.rotateSeconds ?? 20;
        this.syncEditDraft(res.shop.media || []);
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
        this.tab = 'deals';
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
    this.shops
      .uploadMedia(this.shopId, file, {
        caption: this.caption,
        activate: true,
        startsAt: fromLocalInput(this.uploadStartsAt),
        endsAt: fromLocalInput(this.uploadEndsAt),
      })
      .subscribe({
        next: (shop) => {
          this.shop.set(shop);
          this.syncEditDraft(shop.media || []);
          this.caption = '';
          this.uploadStartsAt = '';
          this.uploadEndsAt = '';
          this.showUploadTimes = false;
          this.busy.set(false);
          this.message.set('Deal is live on the display');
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
        this.syncEditDraft(shop.media || []);
        if (this.expandedDealId === item.id) this.expandedDealId = '';
        this.busy.set(false);
        this.message.set('Deleted');
      },
      error: (err) => {
        this.busy.set(false);
        this.message.set(err?.error?.error || 'Delete failed');
      },
    });
  }

  saveRotation(): void {
    const seconds = Math.max(0, Math.min(600, Number(this.rotateSecondsDraft) || 0));
    this.rotateSecondsDraft = seconds;
    this.savePatch({ rotateSeconds: seconds });
  }

  saveDeal(item: DealMedia): void {
    const draft = this.editDraft[item.id] || { caption: '', startsAt: '', endsAt: '' };
    const startsAt = fromLocalInput(draft.startsAt);
    const endsAt = fromLocalInput(draft.endsAt);
    if (startsAt && endsAt && Date.parse(startsAt) > Date.parse(endsAt)) {
      this.message.set('End time must be after start time');
      return;
    }
    const caption = String(draft.caption || '').trim().slice(0, 120);
    const media = this.shop().media.map((m) => {
      if (m.id !== item.id) return m;
      const next: DealMedia = { ...m, caption };
      if (startsAt) next.startsAt = startsAt;
      else delete next.startsAt;
      if (endsAt) next.endsAt = endsAt;
      else delete next.endsAt;
      return next;
    });
    this.savePatch({ media });
  }

  clearSchedule(item: DealMedia): void {
    const current = this.editDraft[item.id] || { caption: item.caption || '', startsAt: '', endsAt: '' };
    this.editDraft[item.id] = { ...current, startsAt: '', endsAt: '' };
    const media = this.shop().media.map((m) => {
      if (m.id !== item.id) return m;
      const next: DealMedia = { ...m };
      delete next.startsAt;
      delete next.endsAt;
      return next;
    });
    this.savePatch({ media });
  }

  scheduleStatus(item: DealMedia): string {
    const now = Date.now();
    if (item.startsAt) {
      const start = Date.parse(item.startsAt);
      if (!Number.isNaN(start) && now < start) return 'Upcoming';
    }
    if (item.endsAt) {
      const end = Date.parse(item.endsAt);
      if (!Number.isNaN(end) && now > end) return 'Ended';
    }
    if (item.startsAt || item.endsAt) return 'Scheduled';
    return '';
  }

  addHoursRow(): void {
    if (!Array.isArray(this.draft.hours)) this.draft.hours = [];
    this.draft.hours = [...this.draft.hours, { label: '', value: '' }];
  }

  removeHoursRow(index: number): void {
    this.draft.hours = (this.draft.hours || []).filter((_, i) => i !== index);
  }

  saveShopInfo(): void {
    const s = this.draft;
    this.savePatch({
      name: s.name,
      tagline: s.tagline,
      address: s.address,
      phone: s.phone,
      hours: (s.hours || [])
        .map((row) => ({
          label: String(row.label || '').trim(),
          value: String(row.value || '').trim(),
        }))
        .filter((row) => row.label || row.value),
      googleReviewUrl: String(s.googleReviewUrl || '').trim(),
      instagramHandle: String(s.instagramHandle || '')
        .trim()
        .replace(/^@+/, ''),
    });
  }

  saveScreen(): void {
    const s = this.draft;
    const seconds = Math.max(0, Math.min(600, Number(this.rotateSecondsDraft) || 0));
    this.rotateSecondsDraft = seconds;
    this.savePatch({
      openWeatherApiKey: s.openWeatherApiKey,
      weatherUnits: s.weatherUnits,
      prayerMethod: s.prayerMethod,
      asr: s.asr,
      prayerShowSunrise: s.prayerShowSunrise,
      coords: s.coords,
      rotateSeconds: seconds,
      modules: s.modules,
    });
  }

  private normalizeDraft(shop: ShopConfig): ShopConfig {
    const draft = structuredClone(shop);
    draft.hours = Array.isArray(draft.hours) ? draft.hours : [];
    draft.googleReviewUrl = draft.googleReviewUrl || '';
    draft.instagramHandle = draft.instagramHandle || '';
    draft.modules = {
      clock: draft.modules?.clock !== false,
      prayer: draft.modules?.prayer !== false,
      weather: draft.modules?.weather !== false,
      worldClocks: draft.modules?.worldClocks !== false,
      hours: draft.modules?.hours !== false,
      social: draft.modules?.social !== false,
    };
    return draft;
  }

  private syncEditDraft(media: DealMedia[]): void {
    const next: Record<string, { caption: string; startsAt: string; endsAt: string }> = {};
    for (const item of media) {
      next[item.id] = {
        caption: item.caption || '',
        startsAt: toLocalInput(item.startsAt),
        endsAt: toLocalInput(item.endsAt),
      };
    }
    this.editDraft = next;
  }

  private savePatch(patch: Partial<ShopConfig>): void {
    this.busy.set(true);
    this.shops.patchShop(this.shopId, patch).subscribe({
      next: (shop) => {
        this.shop.set(shop);
        this.draft = this.normalizeDraft(shop);
        this.rotateSecondsDraft = shop.rotateSeconds ?? 20;
        this.syncEditDraft(shop.media || []);
        this.unlocked.set(true);
        this.busy.set(false);
        this.message.set('Saved');
      },
      error: (err) => {
        this.busy.set(false);
        if (err?.status === 401) {
          this.unlocked.set(false);
          this.message.set('Enter PIN to continue');
        } else {
          this.message.set(err?.error?.error || 'Save failed');
        }
      },
    });
  }
}
