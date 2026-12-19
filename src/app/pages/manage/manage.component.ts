import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import {
  DISPLAY_SCALE_OPTIONS,
  DealMedia,
  ORIENTATION_OPTIONS,
  ShopConfig,
  SUNSPIRE_DEFAULTS,
  normalizeOrientation,
  snapDisplayScale,
} from '../../core/models/shop-config';
import { ShopService } from '../../core/services/shop.service';

type ManageTab = 'deals' | 'settings';
type SchedulePreset = 'now' | 'today' | 'weekend' | 'custom';
type DealDisplayState = 'live' | 'queued' | 'upcoming' | 'ended' | 'off';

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

function endOfLocalDay(base = new Date()): Date {
  const d = new Date(base);
  d.setHours(23, 59, 0, 0);
  return d;
}

function weekendRange(now = new Date()): { start: Date; end: Date } {
  const day = now.getDay(); // 0 Sun … 6 Sat
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (day === 0) {
    // Sunday — weekend is today only remaining
  } else if (day === 6) {
    // Saturday — through Sunday
  } else {
    // Weekday — next Saturday
    const daysUntilSat = 6 - day;
    start.setDate(start.getDate() + daysUntilSat);
  }
  const end = new Date(start);
  if (day === 0) {
    // already Sunday
  } else if (start.getDay() === 6) {
    end.setDate(end.getDate() + 1);
  }
  return { start: start < now ? now : start, end: endOfLocalDay(end) };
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
  private readonly router = inject(Router);
  private readonly shops = inject(ShopService);
  private sub?: Subscription;
  private statusTimer?: number;
  private toastTimer?: number;
  nowMs = signal(Date.now());

  shopId = 'sunspire';
  shop = signal<ShopConfig>(structuredClone(SUNSPIRE_DEFAULTS));
  pin = '';
  unlocked = signal(false);
  busy = signal(false);
  message = signal('');
  rotateSecondsDraft = 0;
  /** Local On/Off + rotate staging until Save. */
  mediaDraft: DealMedia[] = [];
  dealsDirty = false;
  tab: ManageTab = 'deals';
  expandedDealId = '';
  readonly scaleOptions = DISPLAY_SCALE_OPTIONS;
  readonly orientationOptions = ORIENTATION_OPTIONS;
  draft = structuredClone(SUNSPIRE_DEFAULTS);
  editDraft: Record<string, { caption: string; startsAt: string; endsAt: string; preset: SchedulePreset }> =
    {};

  /** Story-style composer */
  composerOpen = false;
  composerFile: File | null = null;
  composerPreview = '';
  composerCaption = '';
  composerPreset: SchedulePreset = 'now';
  composerStartsAt = '';
  composerEndsAt = '';
  replaceDealId = '';
  private thumbRetries = new Map<string, number>();
  private localThumbUrls: Record<string, string> = {};

  ngOnInit(): void {
    this.sub = this.route.paramMap.subscribe((params) => {
      this.shopId = (params.get('shopId') || 'sunspire').toLowerCase();
      this.reload();
    });
    this.statusTimer = window.setInterval(() => this.nowMs.set(Date.now()), 10000);
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    if (this.statusTimer) window.clearInterval(this.statusTimer);
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.revokePreview();
    for (const url of Object.values(this.localThumbUrls)) {
      URL.revokeObjectURL(url);
    }
    this.localThumbUrls = {};
  }

  setTab(next: ManageTab): void {
    this.tab = next;
  }

  dismissMessage(): void {
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = undefined;
    this.message.set('');
  }

  private flashMessage(text: string, autoHideMs = 5000): void {
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = undefined;
    this.message.set(text);
    if (text && autoHideMs > 0) {
      this.toastTimer = window.setTimeout(() => {
        this.message.set('');
        this.toastTimer = undefined;
      }, autoHideMs);
    }
  }

  thumbUrl(item: DealMedia): string {
    return this.localThumbUrls[item.id] || item.url || '';
  }

  onThumbError(item: DealMedia, event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (!img || !item?.id) return;
    const tries = this.thumbRetries.get(item.id) || 0;
    if (tries >= 2) return;
    this.thumbRetries.set(item.id, tries + 1);
    const base = (item.url || '').split('?')[0];
    if (!base) return;
    const delay = tries === 0 ? 500 : 1400;
    window.setTimeout(() => {
      img.src = `${base}?retry=${Date.now()}`;
    }, delay);
  }

  get rotateDealsOn(): boolean {
    return this.rotateSecondsDraft > 0;
  }

  setRotateDeals(on: boolean): void {
    this.rotateSecondsDraft = on ? Math.max(5, this.rotateSecondsDraft || 20) : 0;
    this.dealsDirty = true;
    this.flashMessage('Tap Save to update the TV', 3500);
  }

  markRotateDirty(): void {
    this.dealsDirty = true;
    this.flashMessage('Tap Save to update the TV', 3500);
  }

  /** Hard reload the TV page so a Pi/kiosk picks up a new deploy (same idea as house-display). */
  reloadDisplay(): void {
    window.location.assign(`/${this.shopId}`);
  }

  toggleDealEdit(id: string): void {
    this.expandedDealId = this.expandedDealId === id ? '' : id;
  }

  reload(): void {
    this.shops.getShopState(this.shopId).subscribe({
      next: (res) => {
        this.shop.set(res.shop);
        this.draft = this.normalizeDraft(res.shop);
        this.rotateSecondsDraft = res.shop.rotateSeconds ?? 0;
        this.syncMediaDraft(res.shop.media || []);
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
        this.flashMessage('Unlocked');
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
        this.closeComposer();
        this.flashMessage('Locked');
      },
    });
  }

  openComposerPicker(fileInput: HTMLInputElement, replaceId = ''): void {
    this.replaceDealId = replaceId;
    fileInput.value = '';
    fileInput.click();
  }

  onComposerFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp|gif)$/i.test(file.type || '')) {
      this.message.set('Please choose a JPG, PNG, WebP, or GIF');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      this.message.set('Image must be under 25MB');
      return;
    }
    this.revokePreview();
    this.composerFile = file;
    this.composerPreview = URL.createObjectURL(file);
    this.composerOpen = true;
    this.composerCaption = '';
    this.composerPreset = 'now';
    this.composerStartsAt = '';
    this.composerEndsAt = '';
    if (this.replaceDealId) {
      const existing = this.shop().media.find((m) => m.id === this.replaceDealId);
      if (existing) {
        this.composerCaption = existing.caption || '';
        const draft = this.editDraft[existing.id];
        if (draft) {
          this.composerPreset = draft.preset;
          this.composerStartsAt = draft.startsAt;
          this.composerEndsAt = draft.endsAt;
        }
      }
    }
    input.value = '';
  }

  setComposerPreset(preset: SchedulePreset): void {
    this.composerPreset = preset;
    if (preset === 'custom') return;
    const range = this.rangeForPreset(preset);
    this.composerStartsAt = range.startsAt;
    this.composerEndsAt = range.endsAt;
  }

  setEditPreset(item: DealMedia, preset: SchedulePreset): void {
    const draft = this.editDraft[item.id] || {
      caption: item.caption || '',
      startsAt: '',
      endsAt: '',
      preset: 'now' as SchedulePreset,
    };
    if (preset === 'custom') {
      this.editDraft[item.id] = { ...draft, preset: 'custom' };
      return;
    }
    const range = this.rangeForPreset(preset);
    this.editDraft[item.id] = {
      ...draft,
      preset,
      startsAt: range.startsAt,
      endsAt: range.endsAt,
    };
  }

  closeComposer(): void {
    this.composerOpen = false;
    this.composerFile = null;
    this.replaceDealId = '';
    this.revokePreview();
  }

  shareToTv(): void {
    if (!this.composerFile || this.busy()) return;
    const range = this.scheduleFromPreset(
      this.composerPreset,
      this.composerStartsAt,
      this.composerEndsAt
    );
    if (range.error) {
      this.message.set(range.error);
      return;
    }
    const uploadedFile = this.composerFile;
    const replacingId = this.replaceDealId;
    this.busy.set(true);
    this.message.set('Shrinking photo & posting…');
    this.shops
      .uploadMedia(this.shopId, uploadedFile, {
        caption: this.composerCaption,
        activate: true,
        startsAt: range.startsAt,
        endsAt: range.endsAt,
        replaceId: replacingId || undefined,
      })
      .subscribe({
        next: (shop) => {
          const uploadedId = replacingId || shop.media?.[0]?.id;
          if (uploadedId && uploadedFile) {
            if (this.localThumbUrls[uploadedId]) {
              URL.revokeObjectURL(this.localThumbUrls[uploadedId]);
            }
            this.localThumbUrls[uploadedId] = URL.createObjectURL(uploadedFile);
          }
          this.shop.set(shop);
          this.syncMediaDraft(shop.media || []);
          this.syncEditDraft(shop.media || []);
          this.busy.set(false);
          this.closeComposer();
          this.expandedDealId = '';
          this.flashMessage('Posted — live on the TV');
        },
        error: (err) => {
          this.busy.set(false);
          this.flashMessage(
            err?.message || err?.error?.error || 'Could not post deal',
            8000
          );
        },
      });
  }

  liveDealCount(): number {
    return this.mediaDraft.filter((m) => this.isLiveScheduled(m)).length;
  }

  private isLiveScheduled(item: DealMedia): boolean {
    if (!item.active) return false;
    const now = this.nowMs();
    if (item.endsAt) {
      const end = Date.parse(item.endsAt);
      if (!Number.isNaN(end) && now > end) return false;
    }
    if (item.startsAt) {
      const start = Date.parse(item.startsAt);
      if (!Number.isNaN(start) && now < start) return false;
    }
    return true;
  }

  dealState(item: DealMedia): DealDisplayState {
    if (!item.active) return 'off';
    const now = this.nowMs();
    if (item.endsAt) {
      const end = Date.parse(item.endsAt);
      if (!Number.isNaN(end) && now > end) return 'ended';
    }
    if (item.startsAt) {
      const start = Date.parse(item.startsAt);
      if (!Number.isNaN(start) && now < start) return 'upcoming';
    }
    if (!this.rotateDealsOn) {
      const firstLive = this.mediaDraft.find((m) => this.isLiveScheduled(m));
      if (firstLive && firstLive.id !== item.id) return 'queued';
    }
    return 'live';
  }

  dealStatusLabel(item: DealMedia): string {
    switch (this.dealState(item)) {
      case 'live':
        return 'On TV';
      case 'queued':
        return 'Queued · Rotate off';
      case 'upcoming':
        return 'Scheduled';
      case 'ended':
        return 'Ended · Not on TV';
      default:
        return 'Off';
    }
  }

  activate(item: DealMedia): void {
    // Keep other live deals on so rotation can use more than one.
    this.mediaDraft = this.mediaDraft.map((m) =>
      m.id === item.id ? { ...m, active: true } : m
    );
    this.dealsDirty = true;
    this.flashMessage('Tap Save to update the TV', 3500);
  }

  deactivate(item: DealMedia): void {
    this.mediaDraft = this.mediaDraft.map((m) =>
      m.id === item.id ? { ...m, active: false } : m
    );
    this.dealsDirty = true;
    this.flashMessage('Tap Save to update the TV', 3500);
  }

  discardDealChanges(): void {
    this.syncMediaDraft(this.shop().media || []);
    this.rotateSecondsDraft = this.shop().rotateSeconds ?? 0;
    this.flashMessage('Changes discarded', 3500);
  }

  saveDeals(andReturn = false): void {
    const seconds = this.rotateDealsOn
      ? Math.max(5, Math.min(600, Number(this.rotateSecondsDraft) || 20))
      : 0;
    this.rotateSecondsDraft = seconds;
    this.savePatch(
      {
        media: this.mediaDraft,
        rotateSeconds: seconds,
      },
      seconds > 0
        ? `Saved — ${this.liveDealCount()} live, rotating every ${seconds}s`
        : `Saved — ${this.liveDealCount()} live on the TV`,
      andReturn
    );
  }

  remove(item: DealMedia): void {
    if (!confirm('Delete this deal?')) return;
    this.busy.set(true);
    this.shops.deleteMedia(this.shopId, item.id).subscribe({
      next: (shop) => {
        this.shop.set(shop);
        this.syncMediaDraft(shop.media || []);
        this.syncEditDraft(shop.media || []);
        if (this.expandedDealId === item.id) this.expandedDealId = '';
        this.busy.set(false);
        this.flashMessage('Deleted');
      },
      error: (err) => {
        this.busy.set(false);
        this.flashMessage(err?.error?.error || 'Delete failed', 8000);
      },
    });
  }

  saveDeal(item: DealMedia): void {
    const draft = this.editDraft[item.id] || {
      caption: '',
      startsAt: '',
      endsAt: '',
      preset: 'now' as SchedulePreset,
    };
    const range = this.scheduleFromPreset(draft.preset, draft.startsAt, draft.endsAt);
    if (range.error) {
      this.message.set(range.error);
      return;
    }
    const caption = String(draft.caption || '').trim().slice(0, 120);
    const media = this.shop().media.map((m) => {
      if (m.id !== item.id) return m;
      const next: DealMedia = { ...m, caption };
      if (range.startsAt) next.startsAt = range.startsAt;
      else delete next.startsAt;
      if (range.endsAt) next.endsAt = range.endsAt;
      else delete next.endsAt;
      return next;
    });
    this.savePatch({ media }, 'Deal updated');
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

  saveSettings(andReturn = true): void {
    const s = this.draft;
    const seconds = Math.max(0, Math.min(600, Number(this.rotateSecondsDraft) || 0));
    this.rotateSecondsDraft = seconds;
    const displayScale = snapDisplayScale(Number(s.displayScale));
    const orientation = normalizeOrientation(s.orientation);
    const lat = Number(s.coords?.lat);
    const lon = Number(s.coords?.lon);
    this.draft.displayScale = displayScale;
    this.draft.orientation = orientation;
    this.draft.timeFormat = Number(s.timeFormat) === 24 ? 24 : 12;
    this.draft.coords = {
      lat: Number.isFinite(lat) ? lat : SUNSPIRE_DEFAULTS.coords.lat,
      lon: Number.isFinite(lon) ? lon : SUNSPIRE_DEFAULTS.coords.lon,
    };
    this.savePatch(
      {
        name: String(s.name || '').trim(),
        tagline: String(s.tagline || '').trim(),
        address: String(s.address || '').trim(),
        phone: String(s.phone || '').trim(),
        hours: (s.hours || [])
          .map((row) => ({
            label: String(row.label || '').trim().slice(0, 40),
            value: String(row.value || '').trim().slice(0, 40),
          }))
          .filter((row) => row.label || row.value),
        googleReviewUrl: String(s.googleReviewUrl || '').trim(),
        instagramHandle: String(s.instagramHandle || '')
          .trim()
          .replace(/^@+/, ''),
        openWeatherApiKey: String(s.openWeatherApiKey || '').trim(),
        weatherUnits: s.weatherUnits === 'metric' ? 'metric' : 'imperial',
        weatherEffects: !!s.weatherEffects,
        prayerMethod: s.prayerMethod || 'ISNA',
        asr: s.asr === 'Standard' ? 'Standard' : 'Hanafi',
        prayerShowSunrise: !!s.prayerShowSunrise,
        coords: this.draft.coords,
        timeFormat: this.draft.timeFormat,
        orientation,
        displayScale,
        rotateSeconds: seconds,
        modules: s.modules,
      },
      'Settings saved',
      andReturn
    );
  }

  private rangeForPreset(preset: SchedulePreset): { startsAt: string; endsAt: string } {
    if (preset === 'today') {
      return { startsAt: '', endsAt: toLocalInput(endOfLocalDay().toISOString()) };
    }
    if (preset === 'weekend') {
      const { start, end } = weekendRange();
      return {
        startsAt: toLocalInput(start.toISOString()),
        endsAt: toLocalInput(end.toISOString()),
      };
    }
    return { startsAt: '', endsAt: '' };
  }

  private scheduleFromPreset(
    preset: SchedulePreset,
    startsAtInput: string,
    endsAtInput: string
  ): { startsAt?: string; endsAt?: string; error?: string } {
    if (preset === 'custom') {
      const startsAt = fromLocalInput(startsAtInput);
      const endsAt = fromLocalInput(endsAtInput);
      if (startsAt && endsAt && Date.parse(startsAt) > Date.parse(endsAt)) {
        return { error: 'End time must be after start time' };
      }
      return { startsAt, endsAt };
    }
    if (preset === 'now') return {};
    if (preset === 'today') {
      return { endsAt: endOfLocalDay().toISOString() };
    }
    const { start, end } = weekendRange();
    return { startsAt: start.toISOString(), endsAt: end.toISOString() };
  }

  private revokePreview(): void {
    if (this.composerPreview) {
      URL.revokeObjectURL(this.composerPreview);
      this.composerPreview = '';
    }
  }

  private normalizeDraft(shop: ShopConfig): ShopConfig {
    const draft = structuredClone(shop);
    draft.hours = Array.isArray(draft.hours) ? draft.hours : [];
    draft.googleReviewUrl = draft.googleReviewUrl || '';
    draft.instagramHandle = draft.instagramHandle || '';
    draft.orientation = normalizeOrientation(draft.orientation);
    draft.displayScale = snapDisplayScale(draft.displayScale ?? 1.4);
    draft.timeFormat = Number(draft.timeFormat) === 24 ? 24 : 12;
    draft.asr = draft.asr === 'Standard' ? 'Standard' : 'Hanafi';
    draft.prayerMethod = draft.prayerMethod || 'ISNA';
    draft.prayerShowSunrise = draft.prayerShowSunrise !== false;
    draft.weatherUnits = draft.weatherUnits === 'metric' ? 'metric' : 'imperial';
    draft.weatherEffects = draft.weatherEffects !== false;
    const lat = Number(draft.coords?.lat);
    const lon = Number(draft.coords?.lon);
    draft.coords = {
      lat: Number.isFinite(lat) ? lat : SUNSPIRE_DEFAULTS.coords.lat,
      lon: Number.isFinite(lon) ? lon : SUNSPIRE_DEFAULTS.coords.lon,
    };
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

  private detectPreset(item: DealMedia): SchedulePreset {
    if (!item.startsAt && !item.endsAt) return 'now';
    if (!item.startsAt && item.endsAt) {
      const end = Date.parse(item.endsAt);
      const eod = endOfLocalDay().getTime();
      if (!Number.isNaN(end) && Math.abs(end - eod) < 2 * 60 * 1000) return 'today';
    }
    return 'custom';
  }

  private syncMediaDraft(media: DealMedia[]): void {
    this.mediaDraft = (media || []).map((item) => ({ ...item }));
    this.dealsDirty = false;
  }

  private syncEditDraft(media: DealMedia[]): void {
    const next: Record<
      string,
      { caption: string; startsAt: string; endsAt: string; preset: SchedulePreset }
    > = {};
    for (const item of media) {
      next[item.id] = {
        caption: item.caption || '',
        startsAt: toLocalInput(item.startsAt),
        endsAt: toLocalInput(item.endsAt),
        preset: this.detectPreset(item),
      };
    }
    this.editDraft = next;
  }

  private savePatch(patch: Partial<ShopConfig>, okMessage = 'Saved', andReturn = false): void {
    this.busy.set(true);
    this.shops.patchShop(this.shopId, patch).subscribe({
      next: (shop) => {
        this.shop.set(shop);
        this.draft = this.normalizeDraft(shop);
        this.rotateSecondsDraft = shop.rotateSeconds ?? 0;
        this.syncMediaDraft(shop.media || []);
        this.syncEditDraft(shop.media || []);
        this.expandedDealId = '';
        this.unlocked.set(true);
        this.busy.set(false);
        this.flashMessage(okMessage);
        if (andReturn) {
          void this.router.navigate(['/', this.shopId]);
        }
      },
      error: (err) => {
        this.busy.set(false);
        if (err?.status === 401) {
          this.unlocked.set(false);
          this.flashMessage('Enter PIN to continue');
        } else {
          this.flashMessage(err?.error?.error || 'Save failed', 8000);
        }
      },
    });
  }
}
