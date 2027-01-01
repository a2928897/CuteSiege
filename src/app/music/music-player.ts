import { LOOP_PAD_SECONDS, MUSIC_TRACKS, TrackId, loopSeconds } from './music-tracks';
import { battleResumePoint, planTransition } from './music-transition';

export interface MusicPlayerDeps {
  createContext: () => AudioContext | null;
  loadFile: (file: string) => Promise<ArrayBuffer>;
}

interface Voice {
  id: TrackId;
  source: AudioBufferSourceNode;
  fadeOut: GainNode;
  startedAt: number;
  offset: number;
}

const CURVE_POINTS = 33;
const FADE_IN = Float32Array.from({ length: CURVE_POINTS }, (_, i) =>
  Math.sin((Math.PI / 2) * (i / (CURVE_POINTS - 1))),
);
const FADE_OUT = Float32Array.from(FADE_IN).reverse();
const MUTE_TIME_CONSTANT = 0.04;
const MUTE_SUSPEND_MS = 300;
const RETRY_MS = 10_000;

/**
 * 用 AudioBufferSourceNode 循環播放，接縫由音訊執行緒處理，不占用遊戲的畫面更新。
 * AudioContext 要等玩家第一次操作才建立，這是瀏覽器自動播放規則的要求。
 */
export class MusicPlayer {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private voice: Voice | null = null;
  private wanted: TrackId = 'lobby';
  private enabled = true;
  private visible = true;
  private gain = 1;
  private battleAt = 0;
  private retryAt = 0;
  private suspendTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly buffers = new Map<TrackId, Promise<AudioBuffer>>();

  constructor(private readonly deps: MusicPlayerDeps) {}

  /** 必須在點擊或按鍵事件裡同步呼叫。iOS 中斷音訊（來電、鎖屏）後也靠這裡恢復。 */
  unlock(): void {
    if (!this.enabled || !this.visible) {
      return;
    }
    if (!this.context) {
      this.context = this.deps.createContext();
      if (!this.context) {
        return;
      }
      this.master = this.context.createGain();
      this.master.gain.value = this.gain;
      this.master.connect(this.context.destination);
    }
    if (this.context.state !== 'running') {
      this.syncPlayback();
    }
    void this.refresh();
  }

  setTrack(id: TrackId): void {
    if (this.wanted === id) {
      return;
    }
    this.wanted = id;
    void this.refresh();
  }

  setGain(gain: number): void {
    this.gain = gain;
    this.applyGain();
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) {
      return;
    }
    this.enabled = enabled;
    clearTimeout(this.suspendTimer);
    this.applyGain();
    if (enabled) {
      this.unlock();
    } else {
      this.suspendTimer = setTimeout(() => this.syncPlayback(), MUTE_SUSPEND_MS);
    }
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.syncPlayback();
  }

  private applyGain(): void {
    if (this.context && this.master) {
      this.master.gain.setTargetAtTime(
        this.enabled ? this.gain : 0,
        this.context.currentTime,
        MUTE_TIME_CONSTANT,
      );
    }
  }

  /** state 在 suspend/resume 完成前不會更新，所以一律照目標狀態送出，由瀏覽器依序處理。 */
  private syncPlayback(): void {
    if (!this.context) {
      return;
    }
    const change = this.enabled && this.visible ? this.context.resume() : this.context.suspend();
    change.catch(() => undefined);
  }

  private async refresh(): Promise<void> {
    const context = this.context;
    const id = this.wanted;
    if (!context || !this.enabled || this.voice?.id === id || Date.now() < this.retryAt) {
      return;
    }
    try {
      const buffer = await this.load(context, id);
      if (this.wanted === id && this.enabled && this.voice?.id !== id) {
        this.switchTo(context, id, buffer);
      }
    } catch {
      this.retryAt = Date.now() + RETRY_MS;
    }
  }

  private load(context: AudioContext, id: TrackId): Promise<AudioBuffer> {
    let pending = this.buffers.get(id);
    if (!pending) {
      pending = this.deps
        .loadFile(MUSIC_TRACKS[id].file)
        .then((bytes) => context.decodeAudioData(bytes));
      this.buffers.set(id, pending);
      pending.catch(() => this.buffers.delete(id));
    }
    return pending;
  }

  private switchTo(context: AudioContext, id: TrackId, buffer: AudioBuffer): void {
    const now = context.currentTime;
    const audible = context.state === 'running';
    const from = audible ? this.voice : null;
    const landing = id === 'battle' && this.voice?.id === 'boss' ? this.battleAt : 0;
    const plan = planTransition(
      from?.id ?? null,
      id,
      from ? this.positionAt(from, now) : 0,
      landing,
    );
    const startAt = now + plan.startIn;
    const fadeEnd = startAt + plan.fade;

    if (this.voice?.id === 'battle') {
      this.battleAt = battleResumePoint(this.positionAt(this.voice, fadeEnd));
    }
    if (this.voice) {
      this.stopVoice(this.voice, audible ? startAt : now, audible ? plan.fade : 0);
    }

    const fadeIn = context.createGain();
    fadeIn.gain.value = 0;
    fadeIn.gain.setValueCurveAtTime(FADE_IN, startAt, plan.fade);
    const fadeOut = context.createGain();
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = LOOP_PAD_SECONDS;
    source.loopEnd = LOOP_PAD_SECONDS + loopSeconds(id);
    source.connect(fadeIn).connect(fadeOut).connect(this.master!);
    source.onended = () => fadeOut.disconnect();
    source.start(startAt, LOOP_PAD_SECONDS + plan.offset);
    this.voice = { id, source, fadeOut, startedAt: startAt, offset: plan.offset };

    this.releaseUnused(context, id);
  }

  private stopVoice(voice: Voice, at: number, fade: number): void {
    if (fade > 0) {
      voice.fadeOut.gain.setValueCurveAtTime(FADE_OUT, at, fade);
    }
    voice.source.stop(at + fade);
  }

  private positionAt(voice: Voice, time: number): number {
    const length = loopSeconds(voice.id);
    return (((voice.offset + time - voice.startedAt) % length) + length) % length;
  }

  /** 解碼後的音訊很占記憶體：大廳和戰鬥只留一邊，進戰鬥時先備好王戰曲。 */
  private releaseUnused(context: AudioContext, playing: TrackId): void {
    if (playing === 'lobby') {
      this.buffers.delete('battle');
      this.buffers.delete('boss');
      return;
    }
    this.buffers.delete('lobby');
    this.load(context, 'battle').catch(() => undefined);
    this.load(context, 'boss').catch(() => undefined);
  }
}
