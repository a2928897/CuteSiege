/**
 * 解碼 public/assets/music/*.mp3，客觀檢查削波、響度、靜音和循環接縫。
 * 用法：npm run music:check（需要 ffmpeg）。任何一項不合格就以錯誤結束。
 */
import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOOP_PAD_SECONDS, MUSIC_TRACKS, loopSeconds } from '../../src/app/music/music-tracks.ts';
import { SR, biquad, filter, loudness } from './synth.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const MAX_TOTAL_KB = 2600;
const LUFS_RANGE = [-21, -14];

function decode(file) {
  const { stdout, status } = spawnSync(
    'ffmpeg',
    ['-loglevel', 'error', '-i', file, '-f', 'f32le', '-ac', '2', '-ar', String(SR), 'pipe:1'],
    { maxBuffer: 1 << 29 },
  );
  if (status !== 0) {
    throw new Error(`無法解碼 ${file}`);
  }
  const all = new Float32Array(stdout.buffer, stdout.byteOffset, stdout.byteLength / 4);
  return [0, 1].map((side) =>
    Float64Array.from({ length: all.length / 2 }, (_, i) => all[i * 2 + side]),
  );
}

const db = (v) => 20 * Math.log10(Math.max(v, 1e-9));
const peakOf = (buf) => buf.reduce((max, v) => Math.max(max, Math.abs(v)), 0);

/** 接縫的喀聲是寬頻瞬間跳動：比較接縫附近和整首曲子高頻跳動的大小。 */
function seamClick(loop) {
  return Math.max(
    ...loop.map((channel) => {
      const n = channel.length;
      const window = Math.round(0.05 * SR);
      const joined = Float64Array.from(
        { length: window * 2 },
        (_, i) => channel[(n - window + i) % n],
      );
      const jump = (buf, from, to) => {
        const high = filter(buf, biquad('high', 6000));
        let max = 0;
        for (let i = from; i < to; i += 1) {
          max = Math.max(max, Math.abs(high[i]));
        }
        return max;
      };
      const near = Math.round(0.002 * SR);
      const usual = jump(channel, SR, n - SR);
      return jump(joined, window - near, window + near) / usual;
    }),
  );
}

/** 同一段循環內容在檔案頭尾各出現一次，兩份越像，接縫越聽不出來。 */
function seamMatch(channel, start, length) {
  const size = Math.round(0.1 * SR);
  let diff = 0;
  let energy = 0;
  for (let i = -size; i < size; i += 1) {
    diff += (channel[start + i] - channel[start + length + i]) ** 2;
    energy += channel[start + i] ** 2;
  }
  return 10 * Math.log10(diff / energy);
}

function longestSilence(loop) {
  const size = Math.round(0.02 * SR);
  let run = 0;
  let longest = 0;
  for (let at = 0; at + size <= loop[0].length; at += size) {
    let sum = 0;
    for (const channel of loop) {
      for (let i = at; i < at + size; i += 1) {
        sum += channel[i] ** 2;
      }
    }
    run = db(Math.sqrt(sum / (size * 2))) < -55 ? run + size / SR : 0;
    longest = Math.max(longest, run);
  }
  return longest;
}

const problems = [];
const expect = (ok, message) => ok || problems.push(message);
let totalKb = 0;

for (const [id, track] of Object.entries(MUSIC_TRACKS)) {
  const file = join(ROOT, 'public', track.file);
  const kb = statSync(file).size / 1024;
  totalKb += kb;
  const audio = decode(file);
  const start = Math.round(LOOP_PAD_SECONDS * SR);
  const length = Math.round(loopSeconds(id) * SR);
  expect(audio[0].length >= start * 2 + length - SR * 0.05, `${id}: 檔案比循環長度短`);
  const loop = audio.map((channel) => channel.slice(start, start + length));
  const report = {
    秒數: (length / SR).toFixed(1),
    KB: kb.toFixed(0),
    峰值dBFS: db(Math.max(...loop.map(peakOf))).toFixed(2),
    LUFS: loudness(loop).toFixed(1),
    最長靜音秒: longestSilence(loop).toFixed(2),
    接縫跳動比: seamClick(loop).toFixed(3),
    接縫差異dB: Math.max(...audio.map((channel) => seamMatch(channel, start, length))).toFixed(1),
    直流偏移: Math.max(
      ...loop.map((c) => Math.abs(c.reduce((a, b) => a + b, 0) / c.length)),
    ).toExponential(1),
  };
  console.log(id, report);
  expect(Number(report.峰值dBFS) < -0.3, `${id}: 峰值太高，可能削波`);
  expect(
    Number(report.LUFS) > LUFS_RANGE[0] && Number(report.LUFS) < LUFS_RANGE[1],
    `${id}: 響度超出範圍`,
  );
  expect(Number(report.最長靜音秒) < 0.3, `${id}: 有太長的靜音`);
  expect(Number(report.接縫跳動比) < 1, `${id}: 接縫可能有喀聲`);
  expect(Number(report.接縫差異dB) < -12, `${id}: 循環頭尾內容對不上`);
  expect(Number(report.直流偏移) < 1e-3, `${id}: 有直流偏移`);
}

console.log(`總下載量 ${totalKb.toFixed(0)} KB`);
expect(totalKb < MAX_TOTAL_KB, `總下載量超過 ${MAX_TOTAL_KB} KB`);

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('音樂檢查通過');
