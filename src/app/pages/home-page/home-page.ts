import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CHARACTERS, characterAsset, formatCooldown, getCharacter } from '../../core/characters';
import { PwaInstallService } from '../../core/pwa-install.service';
import { SaveService } from '../../core/save.service';
import { MusicMenu } from '../../music/music-menu';

@Component({
  selector: 'app-home-page',
  imports: [MusicMenu, RouterLink],
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage implements OnInit {
  readonly saves = inject(SaveService);
  readonly pwa = inject(PwaInstallService);
  readonly characters = CHARACTERS;
  readonly selected = computed(() => getCharacter(this.saves.save().settings.selectedCharacterId));

  ngOnInit(): void {
    void this.saves.init();
  }

  portrait(folder: string): string {
    return `assets/characters/${folder}/front.png`;
  }

  selectedPortrait(): string {
    return characterAsset(this.selected(), 'front');
  }

  masteryLevel(id: string): number {
    return this.saves.save().characterMastery[id]?.level ?? 1;
  }

  formatTime(ms: number): string {
    const total = Math.floor(ms / 1000);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }

  toggleOnline(): void {
    void this.saves.setOnlineMode(!this.saves.onlineMode());
  }

  selectCharacter(id: string): void {
    void this.saves.setSelectedCharacter(id);
  }

  cooldownLabel(cooldownMs: number): string {
    return formatCooldown(cooldownMs);
  }

  installApp(): void {
    void this.pwa.install();
  }
}
