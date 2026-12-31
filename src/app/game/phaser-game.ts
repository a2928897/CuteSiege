import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  viewChild,
} from '@angular/core';
import type Phaser from 'phaser';

@Component({
  selector: 'app-phaser-game',
  template: `<div #host class="host"></div>`,
  styles: `
    :host,
    .host {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
})
export class PhaserGame implements AfterViewInit, OnDestroy {
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private game?: Phaser.Game;

  async ngAfterViewInit(): Promise<void> {
    const { createGame } = await import('../../game/create-game');
    this.game = createGame(this.host().nativeElement);
  }

  ngOnDestroy(): void {
    this.game?.destroy(true);
    this.game = undefined;
  }
}
