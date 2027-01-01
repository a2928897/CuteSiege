import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MusicService } from './music/music.service';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  constructor() {
    // 音樂要在任何頁面出現前就開始監聽第一次點擊。
    inject(MusicService);
  }
}
