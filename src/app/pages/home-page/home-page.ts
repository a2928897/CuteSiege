import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SaveService } from '../../core/save.service';

@Component({
  selector: 'app-home-page',
  imports: [RouterLink],
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage implements OnInit {
  readonly saves = inject(SaveService);

  ngOnInit(): void {
    void this.saves.init();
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
}
