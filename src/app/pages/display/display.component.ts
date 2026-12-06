import { Component, HostListener, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription, switchMap, timer } from 'rxjs';
import { ClockComponent } from '../../components/clock/clock.component';
import { PrayerComponent } from '../../components/prayer/prayer.component';
import { WeatherComponent } from '../../components/weather/weather.component';
import { WeatherEffectsComponent } from '../../components/weather-effects/weather-effects.component';
import { WorldClocksComponent } from '../../components/world-clocks/world-clocks.component';
import { PromoComponent } from '../../components/promo/promo.component';
import { ShopInfoComponent } from '../../components/shop-info/shop-info.component';
import { ShopConfig, SUNSPIRE_DEFAULTS } from '../../core/models/shop-config';
import { ShopService } from '../../core/services/shop.service';
import { WeatherService } from '../../core/services/weather.service';

export type ViewOrientation = 'vertical' | 'horizontal';

@Component({
  selector: 'app-display',
  standalone: true,
  imports: [
    RouterLink,
    ClockComponent,
    PrayerComponent,
    WeatherComponent,
    WeatherEffectsComponent,
    WorldClocksComponent,
    PromoComponent,
    ShopInfoComponent,
  ],
  templateUrl: './display.component.html',
  styleUrl: './display.component.scss',
})
export class DisplayComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly shops = inject(ShopService);
  private readonly weatherService = inject(WeatherService);

  readonly shopId = signal('sunspire');
  readonly shop = signal<ShopConfig>(structuredClone(SUNSPIRE_DEFAULTS));
  readonly forcePortrait = signal(false);
  private readonly screenOrientation = signal<ViewOrientation>(this.readScreenOrientation());
  private sub?: Subscription;

  /** Same idea as house-display: forced query, else screen shape. */
  readonly viewOrientation = computed<ViewOrientation>(() => {
    if (this.forcePortrait()) return 'vertical';
    return this.screenOrientation();
  });

  readonly weatherEffect = computed(() => {
    const cfg = this.shop();
    if (!cfg.modules.weather || !cfg.weatherEffects) return 'none';
    return this.weatherService.lastBundle()?.effect || 'none';
  });

  ngOnInit(): void {
    this.sub = this.route.queryParamMap.subscribe((params) => {
      const layout = (params.get('layout') || '').toLowerCase();
      this.forcePortrait.set(layout === 'vertical' || layout === 'portrait');
      this.screenOrientation.set(this.readScreenOrientation());
    });

    this.sub.add(
      this.route.paramMap
        .pipe(
          switchMap((params) => {
            const id = (params.get('shopId') || 'sunspire').toLowerCase();
            this.shopId.set(id);
            return timer(0, 30000).pipe(switchMap(() => this.shops.getShop(id)));
          })
        )
        .subscribe((shop) => this.shop.set(shop))
    );
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  @HostListener('window:resize')
  onResize(): void {
    this.screenOrientation.set(this.readScreenOrientation());
  }

  private readScreenOrientation(): ViewOrientation {
    return window.innerHeight >= window.innerWidth ? 'vertical' : 'horizontal';
  }
}
