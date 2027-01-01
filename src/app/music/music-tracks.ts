export type TrackId = 'lobby' | 'battle' | 'boss';

export interface MusicTrack {
  file: string;
  bpm: number;
  bars: number;
}

/** 遊戲、tools/music 的算圖與檢查腳本共用這份資料。battle 和 boss 速度相同，切換時才能對拍。 */
export const MUSIC_TRACKS: Record<TrackId, MusicTrack> = {
  lobby: { file: 'assets/music/lobby.mp3', bpm: 90, bars: 32 },
  battle: { file: 'assets/music/battle.mp3', bpm: 126, bars: 64 },
  boss: { file: 'assets/music/boss.mp3', bpm: 126, bars: 32 },
};

export const BEATS_PER_BAR = 4;

/**
 * 檔案頭尾各多錄這麼長的循環內容。MP3 解碼器會在開頭多出或少掉幾十毫秒，
 * 只要循環區間落在這段餘裕內，接縫兩側就永遠是連續的波形。
 */
export const LOOP_PAD_SECONDS = 0.25;

export function beatSeconds(id: TrackId): number {
  return 60 / MUSIC_TRACKS[id].bpm;
}

export function loopSeconds(id: TrackId): number {
  return MUSIC_TRACKS[id].bars * BEATS_PER_BAR * beatSeconds(id);
}
