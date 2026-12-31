import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  LastRun,
  PlayerSave,
  RunResult,
  RuntimeConfig,
  createDefaultSave,
  normalizeSave,
} from './models';

const DB_NAME = 'cutesiege';
const STORE = 'progress';
const SAVE_KEY = 'player';

@Injectable({ providedIn: 'root' })
export class SaveService {
  private readonly http = inject(HttpClient);
  private readonly saveSignal = signal<PlayerSave>(createDefaultSave());
  private readonly readySignal = signal(false);
  private readonly syncMessageSignal = signal('單機模式：進度只保存在這台裝置');
  private apiBaseUrl = '';
  private initPromise: Promise<void> | null = null;

  readonly save = this.saveSignal.asReadonly();
  readonly ready = this.readySignal.asReadonly();
  readonly syncMessage = this.syncMessageSignal.asReadonly();
  readonly onlineMode = computed(() => this.saveSignal().settings.onlineMode);

  init(): Promise<void> {
    this.initPromise ??= this.loadProgress();
    return this.initPromise;
  }

  private async loadProgress(): Promise<void> {
    const config = await this.loadConfig();
    this.apiBaseUrl = config.apiBaseUrl.replace(/\/$/, '');
    const local = normalizeSave((await this.readLocal()) ?? createDefaultSave());
    this.saveSignal.set(local);
    if (local.settings.onlineMode) {
      await this.pullRemote(local);
    } else {
      this.syncMessageSignal.set('單機模式：進度只保存在這台裝置');
    }
    this.readySignal.set(true);
  }

  async setOnlineMode(onlineMode: boolean): Promise<void> {
    const next = this.touch({
      ...this.saveSignal(),
      settings: { ...this.saveSignal().settings, onlineMode },
    });
    await this.persist(next);
  }

  async setSelectedCharacter(selectedCharacterId: string): Promise<void> {
    if (!this.readySignal()) {
      await this.init();
    }
    const next = this.touch({
      ...this.saveSignal(),
      settings: { ...this.saveSignal().settings, selectedCharacterId },
    });
    await this.persist(next);
  }

  async applyRun(result: RunResult): Promise<void> {
    const current = this.saveSignal();
    const mastery = current.characterMastery[result.characterId] ?? { xp: 0, level: 1 };
    const masteryXp = mastery.xp + result.masteryXp;
    const lastRun: LastRun = {
      survivedMs: result.survivedMs,
      kills: result.kills,
      level: result.level,
      gold: result.gold,
      victory: result.victory,
      at: Date.now(),
    };
    const achievements = new Set(current.achievements);
    if (result.kills >= 1) {
      achievements.add('first-hit');
    }
    if (result.level >= 5) {
      achievements.add('level-five');
    }
    if (result.victory) {
      achievements.add('first-clear');
    }

    const next = this.touch({
      ...current,
      gold: current.gold + result.gold,
      totalRuns: current.totalRuns + 1,
      bestTimeMs: Math.max(current.bestTimeMs, result.survivedMs),
      bestKills: Math.max(current.bestKills, result.kills),
      characterMastery: {
        ...current.characterMastery,
        [result.characterId]: {
          xp: masteryXp,
          level: 1 + Math.floor(masteryXp / 40),
        },
      },
      achievements: [...achievements],
      lastRun,
    });
    await this.persist(next);
  }

  private async persist(save: PlayerSave): Promise<void> {
    this.saveSignal.set(save);
    await this.writeLocal(save);
    if (!save.settings.onlineMode) {
      this.syncMessageSignal.set('單機模式：進度只保存在這台裝置');
      return;
    }
    await this.pushRemote(save);
  }

  private async pullRemote(local: PlayerSave): Promise<void> {
    try {
      const remote = await firstValueFrom(
        this.http.get<PlayerSave>(this.endpoint('/api/progress'), {
          headers: { 'X-Player-Id': local.playerId },
        }),
      );
      if (remote?.updatedAt > local.updatedAt) {
        const merged = normalizeSave({ ...remote, playerId: local.playerId, settings: local.settings });
        this.saveSignal.set(merged);
        await this.writeLocal(merged);
      }
      this.syncMessageSignal.set('連網模式：已從伺服器同步進度');
    } catch {
      this.syncMessageSignal.set('連網模式：伺服器暫時無法同步，先使用本機進度');
    }
  }

  private async pushRemote(save: PlayerSave): Promise<void> {
    try {
      await firstValueFrom(
        this.http.put(this.endpoint('/api/progress'), save, {
          headers: { 'X-Player-Id': save.playerId },
        }),
      );
      this.syncMessageSignal.set('連網模式：進度已同步到伺服器');
    } catch {
      this.syncMessageSignal.set('連網模式：伺服器同步失敗，本機進度已保存');
    }
  }

  private endpoint(path: string): string {
    return `${this.apiBaseUrl}${path}`;
  }

  private touch(save: PlayerSave): PlayerSave {
    return { ...save, updatedAt: Date.now() };
  }

  private async loadConfig(): Promise<RuntimeConfig> {
    try {
      return await firstValueFrom(this.http.get<RuntimeConfig>('config.json'));
    } catch {
      return { apiBaseUrl: '' };
    }
  }

  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  private async readLocal(): Promise<PlayerSave | null> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).get(SAVE_KEY);
      request.onsuccess = () => resolve((request.result as PlayerSave | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
  }

  private async writeLocal(save: PlayerSave): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.objectStore(STORE).put(save, SAVE_KEY);
    });
  }
}
