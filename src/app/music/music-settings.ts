export interface MusicSettings {
  enabled: boolean;
  /** 0 到 100。 */
  volume: number;
}

export const MUSIC_SETTINGS_KEY = 'cutesiege.music';
export const DEFAULT_MUSIC_SETTINGS: MusicSettings = { enabled: true, volume: 60 };

/** 曲子峰值是 -2 dBFS，乘上這個上限後，兩首交叉淡化重疊時也不會超過 0 dBFS。 */
const MAX_GAIN = 0.88;

export function volumeToGain(volume: number): number {
  return MAX_GAIN * (volume / 100) ** 1.5;
}

export function normalizeMusicSettings(value: unknown): MusicSettings {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Partial<MusicSettings>;
  const volume =
    typeof raw.volume === 'number' && Number.isFinite(raw.volume)
      ? raw.volume
      : DEFAULT_MUSIC_SETTINGS.volume;
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_MUSIC_SETTINGS.enabled,
    volume: Math.min(100, Math.max(0, Math.round(volume))),
  };
}

/** 私密瀏覽或停用儲存空間時 localStorage 會丟例外，音樂仍要能用。 */
export function loadMusicSettings(): MusicSettings {
  try {
    return normalizeMusicSettings(JSON.parse(localStorage.getItem(MUSIC_SETTINGS_KEY) ?? 'null'));
  } catch {
    return { ...DEFAULT_MUSIC_SETTINGS };
  }
}

export function saveMusicSettings(settings: MusicSettings): void {
  try {
    localStorage.setItem(MUSIC_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    return;
  }
}
