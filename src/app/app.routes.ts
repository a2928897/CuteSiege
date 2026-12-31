import { Routes } from '@angular/router';
import { HomePage } from './pages/home-page/home-page';
import { PlayPage } from './pages/play-page/play-page';

export const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'play', component: PlayPage },
  { path: '**', redirectTo: '' },
];
