import { DOCUMENT, DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { EventBus } from '../core/event-bus';
import { HudState } from '../core/models';
import { MusicPlayer } from './music-player';
import {
  DEFAULT_MUSIC_SETTINGS,
  MusicSettings,
  loadMusicSettings,
  normalizeMusicSettings,
  saveMusicSettings,
  volumeToGain,
} from './music-settings';
import { RunMusicState, pickTrack } from './music-transition';

/** 觸控要到放開手指才算使用者操作，所以不能只聽 pointerdown。 */
const GESTURES = ['mousedown', 'pointerup', 'touchend', 'click', 'keydown'];

/** 依照路由和 HUD 事件決定該播哪首曲子，戰鬥場景不需要知道音樂的存在。 */
@Injectable({ providedIn: 'root' })
export class MusicService {
  private readonly document = inject(DOCUMENT);
  private readonly settingsSignal = signal(loadMusicSettings());
  readonly settings = this.settingsSignal.asReadonly();

  private run: RunMusicState = { inRun: false, ended: false, bosses: 0 };
  private readonly player = new MusicPlayer({
    createContext: () => (typeof AudioContext === 'undefined' ? null : new AudioContext()),
    loadFile: async (file) => {
      const response = await fetch(new URL(file, this.document.baseURI));
      if (!response.ok) {
        throw new Error(`${file}: ${response.status}`);
      }
      return response.arrayBuffer();
    },
  });

  constructor() {
    this.applySettings(this.settingsSignal());
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationEnd) {
          const inRun = event.urlAfterRedirects.split(/[?#]/)[0] === '/play';
          this.updateRun({ inRun, ended: false, bosses: 0 });
        }
      });

    const onHud = (payload?: unknown) =>
      this.updateRun({ ...this.run, bosses: (payload as HudState).bosses.length });
    const onEnded = () => this.updateRun({ ...this.run, ended: true });
    const onGesture = () => this.player.unlock();
    const onVisibility = () => this.player.setVisible(!this.document.hidden);
    EventBus.on('hud', onHud);
    EventBus.on('run-ended', onEnded);
    GESTURES.forEach((type) =>
      this.document.addEventListener(type, onGesture, { capture: true, passive: true }),
    );
    this.document.addEventListener('visibilitychange', onVisibility);

    inject(DestroyRef).onDestroy(() => {
      EventBus.off('hud', onHud);
      EventBus.off('run-ended', onEnded);
      GESTURES.forEach((type) =>
        this.document.removeEventListener(type, onGesture, { capture: true }),
      );
      this.document.removeEventListener('visibilitychange', onVisibility);
      this.player.setEnabled(false);
    });
  }

  setEnabled(enabled: boolean): void {
    const { volume } = this.settingsSignal();
    this.store({
      enabled,
      volume: enabled && volume === 0 ? DEFAULT_MUSIC_SETTINGS.volume : volume,
    });
  }

  setVolume(volume: number): void {
    this.store({ ...this.settingsSignal(), volume });
  }

  private store(next: MusicSettings): void {
    const settings = normalizeMusicSettings(next);
    this.settingsSignal.set(settings);
    saveMusicSettings(settings);
    this.applySettings(settings);
  }

  private applySettings(settings: MusicSettings): void {
    this.player.setGain(volumeToGain(settings.volume));
    this.player.setEnabled(settings.enabled);
  }

  private updateRun(run: RunMusicState): void {
    this.run = run;
    this.player.setTrack(pickTrack(run));
  }
}
