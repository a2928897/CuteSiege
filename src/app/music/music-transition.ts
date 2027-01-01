import { BEATS_PER_BAR, TrackId, beatSeconds, loopSeconds } from './music-tracks';

export interface RunMusicState {
  inRun: boolean;
  ended: boolean;
  bosses: number;
}

export function pickTrack({ inRun, ended, bosses }: RunMusicState): TrackId {
  if (!inRun || ended) {
    return 'lobby';
  }
  return bosses > 0 ? 'boss' : 'battle';
}

export interface TransitionPlan {
  /** 幾秒後開始交叉淡化。 */
  startIn: number;
  fade: number;
  /** 新曲從循環的第幾秒開始播。 */
  offset: number;
}

const SCENE_FADE = 0.6;
const BOSS_FADE = 0.3;
const BATTLE_FADE = 0.5;
const SCHEDULE_MARGIN = 0.05;

/**
 * 淡入都從前一小節的尾巴開始，淡化結束時剛好落在新曲的第一拍，重拍不會被淡掉。
 * battle 和 boss 之間會等到拍子邊界才切換；fromPosition 是目前曲子播到循環的第幾秒。
 */
export function planTransition(
  from: TrackId | null,
  to: TrackId,
  fromPosition: number,
  landing: number,
): TransitionPlan {
  if (!from) {
    return { startIn: 0, fade: SCHEDULE_MARGIN, offset: landing };
  }
  const beatMatched = from !== 'lobby' && to !== 'lobby';
  const fade = !beatMatched ? SCENE_FADE : to === 'boss' ? BOSS_FADE : BATTLE_FADE;
  let startIn = 0;
  if (beatMatched) {
    const grid = beatSeconds(from) * (to === 'boss' ? BEATS_PER_BAR / 2 : BEATS_PER_BAR);
    const earliest = fromPosition + fade + SCHEDULE_MARGIN;
    startIn = Math.ceil(earliest / grid) * grid - fromPosition - fade;
  }
  const length = loopSeconds(to);
  return { startIn, fade, offset: (landing - fade + length) % length };
}

/** 王戰結束後從離開時的下一小節接回去，不必每次重聽開頭。 */
export function battleResumePoint(position: number): number {
  const bar = beatSeconds('battle') * BEATS_PER_BAR;
  return (Math.ceil(position / bar - 1e-6) * bar) % loopSeconds('battle');
}
