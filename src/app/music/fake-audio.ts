import { MUSIC_TRACKS, TrackId } from './music-tracks';

interface FakeSource {
  track: TrackId;
  loop: boolean;
  loopStart: number;
  loopEnd: number;
  startedAt: number;
  offset: number;
  stoppedAt: number;
}

/** 測試用：記錄播放器排了哪些音源，時間由測試手動推進。 */
export class FakeAudio {
  currentTime = 0;
  state: AudioContextState = 'suspended';
  gain = 1;
  readonly destination = {};
  readonly sources: FakeSource[] = [];
  readonly loaded: string[] = [];
  created = 0;
  private gainNodes = 0;
  failLoads = false;

  readonly create = (): AudioContext => {
    this.created += 1;
    return this as unknown as AudioContext;
  };

  readonly load = async (file: string): Promise<ArrayBuffer> => {
    this.loaded.push(file);
    if (this.failLoads) {
      throw new Error('offline');
    }
    return { file } as unknown as ArrayBuffer;
  };

  async resume(): Promise<void> {
    this.state = 'running';
  }

  async suspend(): Promise<void> {
    this.state = 'suspended';
  }

  async decodeAudioData(bytes: ArrayBuffer): Promise<AudioBuffer> {
    return bytes as unknown as AudioBuffer;
  }

  createGain(): unknown {
    const audio = this;
    const master = this.sources.length === 0 && this.gainNodes === 0;
    this.gainNodes += 1;
    let value = 1;
    return {
      gain: {
        get value() {
          return value;
        },
        set value(next: number) {
          value = next;
          if (master) {
            audio.gain = next;
          }
        },
        setTargetAtTime: (next: number) => (audio.gain = next),
        setValueCurveAtTime: () => undefined,
      },
      connect: (node: unknown) => node,
      disconnect: () => undefined,
    };
  }

  createBufferSource(): unknown {
    const record: FakeSource = {
      track: 'lobby',
      loop: false,
      loopStart: 0,
      loopEnd: 0,
      startedAt: 0,
      offset: 0,
      stoppedAt: Infinity,
    };
    this.sources.push(record);
    Object.defineProperty(record, 'buffer', {
      set: (buffer: { file: string }) => {
        const ids = Object.keys(MUSIC_TRACKS) as TrackId[];
        record.track = ids.find((id) => MUSIC_TRACKS[id].file === buffer.file)!;
      },
    });
    return Object.assign(record, {
      connect: (node: unknown) => node,
      start: (at: number, offset: number) => {
        record.startedAt = at;
        record.offset = offset;
      },
      stop: (at: number) => (record.stoppedAt = at),
    });
  }

  /** 推進時間後還會繼續響的曲子。 */
  playing(): TrackId[] {
    return this.sources
      .filter((source) => source.stoppedAt === Infinity)
      .map((source) => source.track);
  }
}

export async function settle(): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    await Promise.resolve();
  }
}
