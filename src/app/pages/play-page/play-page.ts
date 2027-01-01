import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { getCharacter } from '../../core/characters';
import { EventBus } from '../../core/event-bus';
import { HudState, RunResult, UpgradeChoice } from '../../core/models';
import { SaveService } from '../../core/save.service';
import { PhaserGame } from '../../game/phaser-game';
import { MusicMenu } from '../../music/music-menu';

@Component({
  selector: 'app-play-page',
  imports: [MusicMenu, PhaserGame],
  templateUrl: './play-page.html',
  styleUrl: './play-page.scss',
})
export class PlayPage implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  readonly saves = inject(SaveService);
  readonly character = () => getCharacter(this.saves.save().settings.selectedCharacterId);

  readonly hud = signal<HudState>({
    hp: 100,
    maxHp: getCharacter(undefined).stats.hp,
    level: 0,
    xp: 0,
    xpToNext: 8,
    timeMs: 0,
    kills: 0,
    enemies: 0,
    bosses: [],
  });
  readonly choices = signal<UpgradeChoice[]>([]);
  readonly result = signal<RunResult | null>(null);

  private readonly onHud = (payload?: unknown) => this.hud.set(payload as HudState);
  private readonly onLevelUp = (payload?: unknown) => this.choices.set(payload as UpgradeChoice[]);
  private readonly onLevelClosed = () => this.choices.set([]);
  private readonly onEnded = (payload?: unknown) => {
    const result = payload as RunResult;
    this.result.set(result);
    void this.saves.applyRun(result);
  };

  async ngOnInit(): Promise<void> {
    if (!this.saves.ready()) {
      await this.saves.init();
    }
    this.hud.update((hud) => ({ ...hud, hp: this.character().stats.hp, maxHp: this.character().stats.hp }));
    EventBus.on('hud', this.onHud);
    EventBus.on('level-up', this.onLevelUp);
    EventBus.on('level-up-closed', this.onLevelClosed);
    EventBus.on('run-ended', this.onEnded);
  }

  ngOnDestroy(): void {
    EventBus.off('hud', this.onHud);
    EventBus.off('level-up', this.onLevelUp);
    EventBus.off('level-up-closed', this.onLevelClosed);
    EventBus.off('run-ended', this.onEnded);
  }

  choose(id: string): void {
    EventBus.emit('choose-upgrade', id);
  }

  formatTime(ms: number): string {
    const total = Math.floor(ms / 1000);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }

  leave(): void {
    void this.router.navigateByUrl('/');
  }
}
