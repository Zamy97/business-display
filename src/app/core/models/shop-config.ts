export type WorldClock = {
  title: string;
  timezone: string;
  flag?: string;
};

export type DealMedia = {
  id: string;
  url: string;
  caption?: string;
  active: boolean;
  createdAt: string;
  /** ISO datetime — deal is hidden before this time. Empty = no start limit. */
  startsAt?: string;
  /** ISO datetime — deal is hidden after this time. Empty = no end limit. */
  endsAt?: string;
};

export type ShopConfig = {
  id: string;
  name: string;
  tagline?: string;
  address?: string;
  phone?: string;
  timezone: string;
  timeFormat: 12 | 24;
  coords: { lat: number; lon: number };
  prayerMethod: 'ISNA' | 'MWL' | 'Egypt' | 'Makkah' | 'Karachi';
  asr: 'Standard' | 'Hanafi';
  prayerShowSunrise: boolean;
  openWeatherApiKey: string;
  weatherUnits: 'imperial' | 'metric';
  weatherMaxHourlies: number;
  weatherMaxDailies: number;
  weatherEffects: boolean;
  worldClocks: WorldClock[];
  modules: {
    clock: boolean;
    prayer: boolean;
    weather: boolean;
    worldClocks: boolean;
  };
  media: DealMedia[];
  /** Seconds between rotating active deal images. 0 = show first active only. */
  rotateSeconds: number;
  updatedAt: string;
};

export const SUNSPIRE_DEFAULTS: ShopConfig = {
  id: 'sunspire',
  name: 'Sunspire Coffee and Bake Shop',
  tagline: 'Your bright spot of the day',
  address: '24420 Van Dyke Ave, Center Line, MI 48015',
  phone: '(586) 210-8660',
  timezone: 'America/Detroit',
  timeFormat: 12,
  coords: { lat: 42.485, lon: -83.0277 },
  prayerMethod: 'ISNA',
  asr: 'Hanafi',
  prayerShowSunrise: true,
  openWeatherApiKey: '',
  weatherUnits: 'imperial',
  weatherMaxHourlies: 2,
  weatherMaxDailies: 4,
  weatherEffects: true,
  worldClocks: [
    { title: 'Makkah', timezone: 'Asia/Riyadh', flag: 'sa' },
    { title: 'Dhaka', timezone: 'Asia/Dhaka', flag: 'bd' },
  ],
  modules: {
    clock: true,
    prayer: true,
    weather: true,
    worldClocks: true,
  },
  media: [],
  rotateSeconds: 20,
  updatedAt: new Date(0).toISOString(),
};

/** Shape expected by prayer/weather components copied from house-display. */
export type DisplayConfig = ShopConfig;
