import { FakeAudio, settle } from './fake-audio';
import { MusicPlayer } from './music-player';
import { LOOP_PAD_SECONDS, loopSeconds } from './music-tracks';

describe('MusicPlayer', () => {
  let audio: FakeAudio;
  let player: MusicPlayer;

  beforeEach(() => {
    vi.useFakeTimers();
    audio = new FakeAudio();
    player = new MusicPlayer({ createContext: audio.create, loadFile: audio.load });
  });

  afterEach(() => vi.useRealTimers());

  async function playing(track: 'lobby' | 'battle' | 'boss'): Promise<void> {
    player.setTrack(track);
    player.unlock();
    await settle();
    audio.currentTime += 5;
  }

  it('stays silent and downloads nothing until the first gesture', async () => {
    player.setTrack('battle');
    player.setVisible(true);
    await settle();
    expect(audio.created).toBe(0);
    expect(audio.loaded).toEqual([]);

    player.unlock();
    await settle();
    expect(audio.state).toBe('running');
    expect(audio.playing()).toEqual(['battle']);
  });

  it('loops exactly one loop length inside the padded file', async () => {
    await playing('lobby');
    const [source] = audio.sources;
    expect(source.loop).toBe(true);
    expect(source.loopStart).toBe(LOOP_PAD_SECONDS);
    expect(source.loopEnd - source.loopStart).toBeCloseTo(loopSeconds('lobby'), 9);
  });

  it('follows lobby, battle, boss and back with only one track left playing', async () => {
    await playing('lobby');
    await playing('battle');
    expect(audio.playing()).toEqual(['battle']);
    await playing('boss');
    expect(audio.playing()).toEqual(['boss']);
    await playing('battle');
    expect(audio.playing()).toEqual(['battle']);
    await playing('lobby');
    expect(audio.playing()).toEqual(['lobby']);
  });

  it('overlaps the old and new track during a switch', async () => {
    await playing('battle');
    await playing('boss');
    const [battle, boss] = audio.sources;
    expect(battle.stoppedAt).toBeGreaterThan(boss.startedAt);
    expect(battle.stoppedAt - boss.startedAt).toBeLessThan(1);
  });

  it('continues the battle track after a boss, but restarts it for a new run', async () => {
    await playing('battle');
    audio.currentTime += 40;
    await playing('boss');
    audio.currentTime += 20;
    await playing('battle');
    expect(audio.sources[2].offset).toBeGreaterThan(40);

    await playing('lobby');
    await playing('battle');
    const fresh = audio.sources[4].offset - LOOP_PAD_SECONDS;
    expect(loopSeconds('battle') - fresh).toBeLessThan(1);
  });

  it('only plays the latest track when switches overlap a slow download', async () => {
    player.unlock();
    player.setTrack('battle');
    player.setTrack('boss');
    await settle();
    expect(audio.sources.map((source) => source.track)).toEqual(['boss']);
  });

  it('prepares the boss track during battle and reuses it', async () => {
    await playing('battle');
    await playing('boss');
    await playing('battle');
    await playing('boss');
    expect(audio.loaded).toEqual(['assets/music/battle.mp3', 'assets/music/boss.mp3']);
  });

  it('pauses while hidden and continues the same source afterwards', async () => {
    await playing('battle');
    player.setVisible(false);
    expect(audio.state).toBe('suspended');
    player.unlock();
    expect(audio.state).toBe('suspended');
    player.setVisible(true);
    expect(audio.state).toBe('running');
    expect(audio.sources).toHaveLength(1);
  });

  it('fades to silence, then suspends when turned off, and resumes when turned on', async () => {
    player.setGain(0.4);
    await playing('battle');
    player.setEnabled(false);
    expect(audio.gain).toBe(0);
    expect(audio.state).toBe('running');
    vi.advanceTimersByTime(1000);
    expect(audio.state).toBe('suspended');

    player.setVisible(false);
    player.setVisible(true);
    expect(audio.state).toBe('suspended');

    player.setEnabled(true);
    expect(audio.state).toBe('running');
    expect(audio.gain).toBe(0.4);
    expect(audio.sources).toHaveLength(1);
  });

  it('downloads nothing while off and starts the right track once turned on', async () => {
    player.setEnabled(false);
    await playing('lobby');
    await playing('battle');
    expect(audio.created).toBe(0);
    player.setEnabled(true);
    await settle();
    expect(audio.playing()).toEqual(['battle']);
  });

  it('recovers on a later gesture when the system interrupted the audio', async () => {
    await playing('battle');
    audio.state = 'interrupted' as AudioContextState;
    player.unlock();
    expect(audio.state).toBe('running');
  });

  it('keeps the current track when a download fails and retries later', async () => {
    await playing('lobby');
    audio.failLoads = true;
    await playing('battle');
    expect(audio.playing()).toEqual(['lobby']);

    audio.failLoads = false;
    player.unlock();
    await settle();
    expect(audio.playing()).toEqual(['lobby']);
    vi.advanceTimersByTime(11_000);
    player.unlock();
    await settle();
    expect(audio.playing()).toEqual(['battle']);
  });
});
