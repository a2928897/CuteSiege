import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { EventBus } from '../core/event-bus';
import { FakeAudio, settle } from './fake-audio';
import { MusicMenu } from './music-menu';
import { MUSIC_SETTINGS_KEY } from './music-settings';
import { MusicService } from './music.service';

@Component({ template: '' })
class BlankPage {}

describe('music in the app', () => {
  let audio: FakeAudio;

  beforeEach(() => {
    localStorage.clear();
    audio = new FakeAudio();
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          return audio.create();
        }
      },
    );
    vi.stubGlobal('fetch', async (url: URL) => ({
      ok: true,
      arrayBuffer: () => audio.load(url.pathname.slice(1)),
    }));
    TestBed.configureTestingModule({
      imports: [MusicMenu],
      providers: [
        provideRouter([
          { path: '', component: BlankPage },
          { path: 'play', component: BlankPage },
        ]),
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('switches tracks with the route, the bosses on the HUD and the end of a run', async () => {
    TestBed.inject(MusicService);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    expect(audio.created).toBe(0);
    document.dispatchEvent(new Event('pointerup'));
    await settle();
    expect(audio.playing()).toEqual(['lobby']);

    await router.navigateByUrl('/play');
    await settle();
    expect(audio.playing()).toEqual(['battle']);

    EventBus.emit('hud', { bosses: [{ id: 1 }] });
    await settle();
    expect(audio.playing()).toEqual(['boss']);

    EventBus.emit('hud', { bosses: [] });
    await settle();
    expect(audio.playing()).toEqual(['battle']);

    EventBus.emit('run-ended', {});
    await settle();
    expect(audio.playing()).toEqual(['lobby']);
  });

  it('turns music off and changes volume from the menu, and remembers both', async () => {
    const fixture = TestBed.createComponent(MusicMenu);
    const root: HTMLElement = fixture.nativeElement;
    const click = async (selector: string) => {
      root.querySelector<HTMLElement>(selector)!.click();
      await fixture.whenStable();
    };

    await fixture.whenStable();
    await click('.open');
    expect(root.querySelector('.switch')!.textContent).toContain('已開啟');

    const slider = root.querySelector<HTMLInputElement>('input')!;
    slider.value = '35';
    slider.dispatchEvent(new Event('input'));
    await click('.switch');
    expect(root.querySelector('.switch')!.textContent).toContain('已關閉');
    expect(slider.disabled).toBe(true);
    expect(JSON.parse(localStorage.getItem(MUSIC_SETTINGS_KEY)!)).toEqual({
      enabled: false,
      volume: 35,
    });
  });

  it('restores an audible volume when music is turned on from zero', () => {
    const music = TestBed.inject(MusicService);
    music.setVolume(0);
    music.setEnabled(false);
    music.setEnabled(true);
    expect(music.settings()).toEqual({ enabled: true, volume: 60 });
  });

  it('keeps menu key presses away from the game', async () => {
    const fixture = TestBed.createComponent(MusicMenu);
    document.body.append(fixture.nativeElement);
    const seen = vi.fn();
    window.addEventListener('keydown', seen);
    await fixture.whenStable();
    fixture.nativeElement
      .querySelector('.open')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    window.removeEventListener('keydown', seen);
    expect(seen).not.toHaveBeenCalled();
  });
});
