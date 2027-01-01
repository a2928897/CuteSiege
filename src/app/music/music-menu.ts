import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { MusicService } from './music.service';

@Component({
  selector: 'app-music-menu',
  templateUrl: './music-menu.html',
  styleUrl: './music-menu.scss',
  host: {
    '(document:pointerdown)': 'closeOutside($event)',
    '(keydown)': 'onKeydown($event)',
  },
})
export class MusicMenu {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly music = inject(MusicService);
  readonly open = signal(false);
  readonly silent = computed(
    () => !this.music.settings().enabled || this.music.settings().volume === 0,
  );

  toggleMenu(event: MouseEvent): void {
    this.open.update((open) => !open);
    this.releaseFocus(event);
  }

  toggleMusic(event: MouseEvent): void {
    this.music.setEnabled(!this.music.settings().enabled);
    this.releaseFocus(event);
  }

  setVolume(event: Event): void {
    this.music.setVolume(Number((event.target as HTMLInputElement).value));
  }

  closeOutside(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  /** Phaser 在 window 上攔截方向鍵和空白鍵，焦點在選單裡時要先擋下，鍵盤才調得動音量。 */
  onKeydown(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.key === 'Escape') {
      this.open.set(false);
    }
  }

  /** 用滑鼠或手指操作後把焦點還給遊戲，不然方向鍵會變成調音量而不是移動。 */
  releaseFocus(event: MouseEvent): void {
    if (event.detail > 0) {
      (event.currentTarget as HTMLElement).blur();
    }
  }
}
