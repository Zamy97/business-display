export type WorldClock = {
  title: string;
  timezone: string;
  flag?: string;
};

export type HoursLine = {
  label: string;
  value: string;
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

export type DisplayOrientation = 'auto' | 'vertical' | 'horizontal';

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
  /** Store hours shown on the kiosk (e.g. Mon–Fri / 6 AM – 7 PM). */
  hours: HoursLine[];
  /** Google review / Maps URL used for the on-screen QR code. */
  googleReviewUrl: string;
  /** Instagram username without @. */
  instagramHandle: string;
  /** Same idea as house-display: auto follows the screen; force vertical/horizontal for the TV. */
  orientation: DisplayOrientation;
  /** Overall UI zoom (TV viewing distance). Same steps as house-display Compact → Extra large. */
  displayScale: number;
  modules: {
    clock: boolean;
    prayer: boolean;
    weather: boolean;
    worldClocks: boolean;
    hours: boolean;
    social: boolean;
  };
  media: DealMedia[];
  /** Seconds between rotating active deal images. 0 = show first active only. */
  rotateSeconds: number;
  updatedAt: string;
};

export const DISPLAY_SCALE_OPTIONS: { value: number; label: string }[] = [
  { value: 1.0, label: 'Compact' },
  { value: 1.2, label: 'Comfortable' },
  { value: 1.4, label: 'TV (default)' },
  { value: 1.6, label: 'Large TV' },
  { value: 1.8, label: 'Extra large' },
];

export const ORIENTATION_OPTIONS: { value: DisplayOrientation; label: string }[] = [
  { value: 'auto', label: 'Auto (follow screen)' },
  { value: 'vertical', label: 'Vertical (tall)' },
  { value: 'horizontal', label: 'Horizontal (wide)' },
];

/** Keep select values valid when old or unknown scales are stored. */
export function snapDisplayScale(value: number): number {
  const options = DISPLAY_SCALE_OPTIONS.map((o) => o.value);
  const n = Number(value);
  if (options.includes(n)) return n;
  if (!Number.isFinite(n)) return 1.4;
  return options.reduce((best, cur) => (Math.abs(cur - n) < Math.abs(best - n) ? cur : best));
}

export function normalizeOrientation(value: unknown): DisplayOrientation {
  if (value === 'vertical' || value === 'horizontal' || value === 'auto') return value;
  return 'auto';
}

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
  hours: [
    { label: 'Mon–Fri', value: '6 AM – 7 PM' },
    { label: 'Sat–Sun', value: '8 AM – 7 PM' },
  ],
  googleReviewUrl:
    'https://www.google.com/maps/search/?api=1&query=Sunspire+Coffee+and+Bake+Shop+Center+Line+MI',
  instagramHandle: '',
  orientation: 'auto',
  displayScale: 1.4,
  modules: {
    clock: true,
    prayer: true,
    weather: true,
    worldClocks: true,
    hours: true,
    social: true,
  },
  media: [],
  rotateSeconds: 20,
  updatedAt: new Date(0).toISOString(),
};

/** Shape expected by prayer/weather components copied from house-display. */
export type DisplayConfig = ShopConfig;
