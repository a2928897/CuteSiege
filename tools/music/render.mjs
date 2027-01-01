/**
 * 把 songs.mjs 的樂譜算成 public/assets/music/*.mp3。
 * 用法：npm run music            （需要 ffmpeg）
 *       npm run music -- --wav 目錄  （另存未壓縮的循環，供檢查用）
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LOOP_PAD_SECONDS,
  MUSIC_TRACKS,
  beatSeconds,
  loopSeconds,
} from '../../src/app/music/music-tracks.ts';
import { SONGS, findClashes } from './songs.mjs';
import {
  DRUMS,
  SR,
  VOICES,
  biquad,
  echo,
  filter,
  limit,
  loudness,
  midiToHz,
  place,
  reverb,
  rng,
  stereo,
} from './synth.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const CEILING = 10 ** (-2 / 20);
const BITRATE = '72k';
const OUTPUT_RATE = 32000;

function renderPart(part, notes, beatSamples, length, swing, seed) {
  const bus = stereo(length);
  const random = rng(seed);
  const cache = new Map();
  for (const note of notes) {
    const seconds = ((note.beats ?? 0) * beatSamples) / SR;
    const key = `${note.midi ?? ''}:${seconds.toFixed(3)}`;
    if (!cache.has(key)) {
      cache.set(
        key,
        VOICES[part] ? VOICES[part](midiToHz(note.midi), seconds) : DRUMS[part](seconds),
      );
    }
    const offbeat = Math.abs((note.beat % 1) - 0.5) < 1e-6 ? swing : 0;
    const human = 0.94 + random() * 0.12;
    place(bus, cache.get(key), (note.beat + offbeat) * beatSamples, (note.vel ?? 1) * human, 0);
  }
  return bus;
}

function addTo(target, bus, gain) {
  target.forEach((channel, side) => bus[side].forEach((v, i) => (channel[i] += v * gain)));
}

function render(id) {
  const { compose, swing, target, echoBeats, mix } = SONGS[id];
  const song = compose();
  if (song.bars !== MUSIC_TRACKS[id].bars) {
    throw new Error(`${id} 的小節數和 music-tracks.ts 不一致`);
  }
  const clashes = findClashes(song);
  if (clashes.length) {
    throw new Error(`${id} 有刺耳的旋律音：${clashes.join('、')}`);
  }
  const beatSamples = beatSeconds(id) * SR;
  const length = Math.round(loopSeconds(id) * SR);
  const dry = stereo(length);
  const echoSend = stereo(length);
  const reverbSend = stereo(length);

  Object.entries(song.parts).forEach(([part, notes], index) => {
    const level = mix[part];
    const mono = renderPart(part, notes, beatSamples, length, swing, 1000 + index);
    const gain = 10 ** ((level.lufs - loudness(mono)) / 20);
    const panned = stereo(length);
    place(panned, mono[0], 0, gain * Math.SQRT2, level.pan);
    addTo(dry, panned, 1);
    if (level.echo) {
      addTo(echoSend, panned, level.echo);
    }
    if (level.reverb) {
      addTo(reverbSend, panned, level.reverb);
    }
  });

  const echoes = echo(echoSend, echoBeats * beatSeconds(id), [0.8, 0.4, 0.18]);
  addTo(dry, echoes, 1);
  addTo(reverbSend, echoes, 0.3);
  addTo(dry, reverb(reverbSend), 0.9);

  let bus = dry.map((channel) => filter(channel, biquad('high', 36), true));
  for (let pass = 0; pass < 3; pass += 1) {
    const gain = 10 ** ((target - loudness(bus)) / 20);
    bus = limit(
      bus.map((channel) => channel.map((v) => v * gain)),
      CEILING,
    );
  }
  return bus;
}

function toWav(bus, from, count) {
  const length = bus[0].length;
  const data = Buffer.alloc(44 + count * 8);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + count * 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(3, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(SR, 24);
  data.writeUInt32LE(SR * 8, 28);
  data.writeUInt16LE(8, 32);
  data.writeUInt16LE(32, 34);
  data.write('data', 36);
  data.writeUInt32LE(count * 8, 40);
  for (let i = 0; i < count; i += 1) {
    const at = (((from + i) % length) + length) % length;
    data.writeFloatLE(bus[0][at], 44 + i * 8);
    data.writeFloatLE(bus[1][at], 48 + i * 8);
  }
  return data;
}

const wavFlag = process.argv.indexOf('--wav');
const wavDir = wavFlag > 0 ? process.argv[wavFlag + 1] : null;

for (const id of Object.keys(MUSIC_TRACKS)) {
  const bus = render(id);
  const length = bus[0].length;
  const pad = Math.round(LOOP_PAD_SECONDS * SR);
  const file = join(ROOT, 'public', MUSIC_TRACKS[id].file);
  mkdirSync(dirname(file), { recursive: true });
  const result = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'wav',
      '-i',
      'pipe:0',
      '-map_metadata',
      '-1',
      '-fflags',
      '+bitexact',
      '-flags:a',
      '+bitexact',
    ].concat([
      '-ar',
      String(OUTPUT_RATE),
      '-c:a',
      'libmp3lame',
      '-abr',
      '1',
      '-b:a',
      BITRATE,
      '-compression_level',
      '0',
      file,
    ]),
    { input: toWav(bus, -pad, length + pad * 2), stdio: ['pipe', 'inherit', 'inherit'] },
  );
  if (result.status !== 0) {
    throw new Error(`ffmpeg 編碼 ${id} 失敗`);
  }
  if (wavDir) {
    mkdirSync(wavDir, { recursive: true });
    writeFileSync(join(wavDir, `${id}.wav`), toWav(bus, 0, length));
  }
  console.log(
    `${id}: ${(length / SR).toFixed(1)} 秒, ${(statSync(file).size / 1024).toFixed(0)} KB`,
  );
}
