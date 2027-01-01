import {
  DEFAULT_MUSIC_SETTINGS,
  MUSIC_SETTINGS_KEY,
  loadMusicSettings,
  normalizeMusicSettings,
  saveMusicSettings,
  volumeToGain,
} from './music-settings';

describe('music settings', () => {
  beforeEach(() => localStorage.clear());

  it('defaults to on at a moderate volume', () => {
    expect(loadMusicSettings()).toEqual({ enabled: true, volume: 60 });
  });

  it('remembers what was saved', () => {
    saveMusicSettings({ enabled: false, volume: 25 });
    expect(loadMusicSettings()).toEqual({ enabled: false, volume: 25 });
  });

  it('repairs broken or out-of-range values', () => {
    localStorage.setItem(MUSIC_SETTINGS_KEY, '{oops');
    expect(loadMusicSettings()).toEqual(DEFAULT_MUSIC_SETTINGS);
    expect(normalizeMusicSettings({ enabled: 'yes', volume: 900 })).toEqual({
      enabled: true,
      volume: 100,
    });
    expect(normalizeMusicSettings({ enabled: false, volume: -3 })).toEqual({
      enabled: false,
      volume: 0,
    });
    expect(normalizeMusicSettings({ volume: Number.NaN })).toEqual(DEFAULT_MUSIC_SETTINGS);
  });

  it('maps volume to a rising gain that leaves room for crossfades', () => {
    expect(volumeToGain(0)).toBe(0);
    expect(volumeToGain(50)).toBeGreaterThan(volumeToGain(25));
    const peakOfTwoTracksMidFade = 10 ** (-2 / 20) * Math.SQRT2;
    expect(volumeToGain(100) * peakOfTwoTracksMidFade).toBeLessThan(1);
  });
});
