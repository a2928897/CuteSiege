/** 純程式合成的樂器與混音工具，不使用任何取樣或第三方素材。 */

export const SR = 44100;
const TAU = Math.PI * 2;
const TABLE = 4096;

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

const samples = (seconds) => Math.max(1, Math.round(seconds * SR));

/** 結尾 8 毫秒收到零，避免音符被切斷時出現喀聲。 */
function fadeTail(buf) {
  const n = Math.min(buf.length, samples(0.008));
  for (let i = 0; i < n; i += 1) {
    buf[buf.length - 1 - i] *= i / n;
  }
  return buf;
}

function partials(freq, seconds, list, attack = 0.002) {
  const n = samples(seconds);
  const out = new Float64Array(n);
  const attackN = samples(attack);
  for (const [ratio, amp, tau] of list) {
    const hz = freq * ratio;
    if (hz > 13000) {
      continue;
    }
    const step = (TAU * hz) / SR;
    const decay = Math.exp(-1 / (tau * SR));
    let env = amp;
    for (let i = 0; i < n; i += 1) {
      out[i] += Math.sin(step * i) * env * Math.min(1, i / attackN);
      env *= decay;
    }
  }
  return fadeTail(out);
}

function wavetable(freq, harmonic, limitHz = 9000) {
  const table = new Float64Array(TABLE + 1);
  for (let h = 1; h <= 40 && h * freq < limitHz; h += 1) {
    const amp = harmonic(h);
    if (!amp) {
      continue;
    }
    for (let i = 0; i <= TABLE; i += 1) {
      table[i] += Math.sin((TAU * h * i) / TABLE) * amp;
    }
  }
  return table;
}

function adsr(i, n, { a, d, s, r }) {
  const t = i / SR;
  const left = (n - i) / SR;
  const body = t < a ? t / a : s + (1 - s) * Math.exp(-(t - a) / d);
  return body * Math.min(1, left / r);
}

function osc(
  freq,
  seconds,
  table,
  env,
  { vibrato = 0, vibratoHz = 5.4, detune = 0, dark = null, darkTau = 0.1 } = {},
) {
  const n = samples(seconds + env.r);
  const out = new Float64Array(n);
  const base = (freq * 2 ** (detune / 1200) * TABLE) / SR;
  let phase = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / SR;
    const depth = vibrato * Math.min(1, Math.max(0, (t - 0.18) / 0.25));
    const idx = Math.floor(phase);
    const frac = phase - idx;
    let value = table[idx] + (table[idx + 1] - table[idx]) * frac;
    if (dark) {
      const low = dark[idx] + (dark[idx + 1] - dark[idx]) * frac;
      const bright = Math.exp(-t / darkTau);
      value = value * bright + low * (1 - bright);
    }
    out[i] = value * adsr(i, n, env);
    phase += base * (1 + depth * Math.sin(TAU * vibratoHz * t));
    if (phase >= TABLE) {
      phase -= TABLE;
    }
  }
  return fadeTail(out);
}

export function biquad(type, hz, q = 0.707) {
  const w = (TAU * hz) / SR;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b =
    type === 'low'
      ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2]
      : type === 'high'
        ? [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2]
        : [alpha, 0, -alpha];
  return [...b.map((v) => v / a0), (-2 * cos) / a0, (1 - alpha) / a0];
}

/** loop 為 true 時先空跑一圈，讓濾波器狀態在接縫處連續。 */
export function filter(buf, [b0, b1, b2, a1, a2], loop = false) {
  const out = new Float64Array(buf.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let pass = loop ? 0 : 1; pass < 2; pass += 1) {
    for (let i = 0; i < buf.length; i += 1) {
      const y = b0 * buf[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = buf[i];
      y2 = y1;
      y1 = y;
      out[i] = y;
    }
  }
  return out;
}

function noise(seconds, seed) {
  const random = rng(seed);
  return Float64Array.from({ length: samples(seconds) }, () => random() * 2 - 1);
}

function decay(buf, tau, attack = 0.001) {
  return fadeTail(
    buf.map((v, i) => v * Math.exp(-i / (tau * SR)) * Math.min(1, i / (attack * SR))),
  );
}

function mix(...bufs) {
  const out = new Float64Array(Math.max(...bufs.map((b) => b.length)));
  bufs.forEach((b) => b.forEach((v, i) => (out[i] += v)));
  return out;
}

function sweep(seconds, from, to, sweepTau, tau) {
  const out = new Float64Array(samples(seconds));
  let phase = 0;
  for (let i = 0; i < out.length; i += 1) {
    const t = i / SR;
    phase += (TAU * (to + (from - to) * Math.exp(-t / sweepTau))) / SR;
    out[i] = Math.sin(phase) * Math.exp(-t / tau) * Math.min(1, t / 0.0015);
  }
  return fadeTail(out);
}

/** 音高樂器：(頻率, 秒數) => 單聲道波形。 */
export const VOICES = {
  musicBox: (f) => {
    const t = 0.85 * (600 / f) ** 0.35;
    return partials(f, 2.2, [
      [1, 1, t],
      [2, 0.28, t * 0.6],
      [3.01, 0.16, t * 0.32],
      [5.42, 0.07, t * 0.12],
    ]);
  },
  marimba: (f) =>
    partials(f, 0.9, [
      [1, 1, 0.26],
      [2, 0.12, 0.14],
      [3.93, 0.26, 0.06],
      [9.1, 0.07, 0.02],
    ]),
  pluck: (f) => {
    const list = [];
    for (let h = 1; h <= 14; h += 1) {
      list.push([
        h * (1 + 0.00012 * h * h),
        (Math.sin(Math.PI * h * 0.22) / h) * 1.2,
        0.5 / (1 + 0.35 * (h - 1)),
      ]);
    }
    return partials(f, 1.3, list, 0.0015);
  },
  flute: (f, d) =>
    osc(
      f,
      d,
      wavetable(f, (h) => [0, 1, 0.24, 0.1, 0.03][h] ?? 0),
      { a: 0.05, d: 0.3, s: 0.82, r: 0.12 },
      { vibrato: 0.005, vibratoHz: 5 },
    ),
  lead: (f, d) =>
    osc(
      f,
      d,
      wavetable(f, (h) => (Math.sin(Math.PI * h * 0.3) / h) * Math.exp(-h * 0.07), 7500),
      { a: 0.006, d: 0.16, s: 0.55, r: 0.06 },
      { vibrato: 0.006 },
    ),
  brass: (f, d) =>
    osc(
      f,
      d,
      wavetable(f, (h) => Math.exp(-h * 0.2) / h ** 0.6, 6000),
      { a: 0.02, d: 0.12, s: 0.5, r: 0.07 },
      { dark: wavetable(f, (h) => Math.exp(-h * 0.7), 3000), darkTau: 0.14 },
    ),
  bass: (f, d) =>
    osc(
      f,
      d,
      wavetable(f, (h) => Math.exp(-h * 0.16) / h ** 0.8, 3200),
      { a: 0.004, d: 0.2, s: 0.6, r: 0.04 },
      { dark: wavetable(f, (h) => Math.exp(-(h - 1) * 0.75), 1500), darkTau: 0.07 },
    ),
  softBass: (f, d) =>
    osc(
      f,
      d,
      wavetable(f, (h) => Math.exp(-(h - 1) * 0.85), 1500),
      { a: 0.012, d: 0.5, s: 0.5, r: 0.09 },
    ),
  padA: (f, d) => pad(f, d, -6),
  padB: (f, d) => pad(f, d, 6),
};

function pad(f, d, detune) {
  const table = wavetable(f, (h) => Math.exp(-h * 0.32) / h ** 0.7, 4000);
  const env = { a: 0.22, d: 1, s: 0.85, r: 0.35 };
  return mix(osc(f, d, table, env, { detune }), osc(f, d, table, env, { detune: detune * -0.35 }));
}

export const DRUMS = {
  kick: () =>
    mix(
      sweep(0.3, 190, 52, 0.028, 0.11),
      decay(filter(noise(0.02, 11), biquad('band', 2600, 0.8)), 0.004).map((v) => v * 0.7),
    ),
  softKick: () => sweep(0.26, 120, 55, 0.02, 0.09),
  snare: () =>
    mix(
      sweep(0.16, 260, 185, 0.02, 0.05).map((v) => v * 0.7),
      decay(filter(filter(noise(0.22, 21), biquad('high', 1500)), biquad('low', 8500)), 0.06).map(
        (v) => v * 0.7,
      ),
    ),
  clap: () => {
    const body = decay(filter(noise(0.18, 31), biquad('band', 1700, 0.9)), 0.05);
    const out = new Float64Array(body.length + samples(0.03));
    [0, 0.011, 0.022].forEach((at, k) =>
      body.forEach((v, i) => (out[i + samples(at)] += v * [0.5, 0.6, 1][k])),
    );
    return out;
  },
  rim: () =>
    partials(
      820,
      0.07,
      [
        [1, 1, 0.012],
        [2.1, 0.5, 0.008],
      ],
      0.0006,
    ),
  hat: () =>
    decay(filter(filter(noise(0.07, 41), biquad('high', 7000)), biquad('low', 12000)), 0.016),
  openHat: () =>
    decay(filter(filter(noise(0.26, 51), biquad('high', 6500)), biquad('low', 12000)), 0.075),
  shaker: () => decay(filter(noise(0.1, 61), biquad('band', 5200, 0.9)), 0.028, 0.014),
  tomHigh: () => sweep(0.3, 260, 165, 0.04, 0.11),
  tomLow: () => sweep(0.36, 180, 105, 0.05, 0.13),
  crash: () =>
    decay(filter(filter(noise(1.7, 71), biquad('high', 4200)), biquad('low', 11000)), 0.42, 0.002),
  riser: (d) => {
    const buf = filter(filter(noise(d, 81), biquad('high', 2500)), biquad('low', 9000));
    return fadeTail(buf.map((v, i) => v * (i / buf.length) ** 2.4));
  },
};

export function stereo(length) {
  return [new Float64Array(length), new Float64Array(length)];
}

/** 音符超過結尾時繞回開頭，餘音自然接到下一圈。 */
export function place(bus, buf, at, gain, pan) {
  const [left, right] = bus;
  const length = left.length;
  const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  let pos = ((Math.round(at) % length) + length) % length;
  for (let i = 0; i < buf.length; i += 1) {
    left[pos] += buf[i] * gl;
    right[pos] += buf[i] * gr;
    pos += 1;
    if (pos === length) {
      pos = 0;
    }
  }
}

export function echo(bus, seconds, taps) {
  const [left, right] = bus;
  const length = left.length;
  const out = stereo(length);
  taps.forEach((gain, k) => {
    const shift = Math.round(seconds * SR * (k + 1));
    const flip = k % 2 === 0;
    for (let i = 0; i < length; i += 1) {
      const from = (i - shift + length * 2) % length;
      out[0][i] += (flip ? right : left)[from] * gain;
      out[1][i] += (flip ? left : right)[from] * gain;
    }
  });
  return out;
}

const COMBS = [1116, 1188, 1277, 1356, 1422, 1491];
const ALLPASS = [556, 441, 341];

export function reverb(bus, { feedback = 0.8, damp = 0.35 } = {}) {
  return bus.map((channel, side) => {
    const input = filter(channel, biquad('high', 220), true);
    const spread = side * 23;
    const combs = COMBS.map((size) => ({ buf: new Float64Array(size + spread), pos: 0, low: 0 }));
    const passes = ALLPASS.map((size) => ({ buf: new Float64Array(size + spread), pos: 0 }));
    const out = new Float64Array(input.length);
    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i < input.length; i += 1) {
        let sum = 0;
        for (const comb of combs) {
          const value = comb.buf[comb.pos];
          comb.low = value * (1 - damp) + comb.low * damp;
          comb.buf[comb.pos] = input[i] + comb.low * feedback;
          comb.pos = (comb.pos + 1) % comb.buf.length;
          sum += value;
        }
        for (const ap of passes) {
          const value = ap.buf[ap.pos];
          ap.buf[ap.pos] = sum + value * 0.5;
          sum = value - sum;
          ap.pos = (ap.pos + 1) % ap.buf.length;
        }
        out[i] = sum / COMBS.length;
      }
    }
    return out;
  });
}

/** ITU-R BS.1770 整合響度（LUFS），循環計算。 */
export function loudness(bus) {
  const shelf = kShelf();
  const high = kHigh();
  const weighted = bus.map((channel) => filter(filter(channel, shelf, true), high, true));
  const size = Math.round(0.4 * SR);
  const hop = Math.round(0.1 * SR);
  const powers = [];
  for (let start = 0; start + size <= weighted[0].length; start += hop) {
    let sum = 0;
    for (const channel of weighted) {
      for (let i = start; i < start + size; i += 1) {
        sum += channel[i] * channel[i];
      }
    }
    powers.push(sum / size);
  }
  const toLufs = (p) => -0.691 + 10 * Math.log10(p);
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const loud = powers.filter((p) => p > 0 && toLufs(p) > -70);
  if (!loud.length) {
    return -Infinity;
  }
  const gate = toLufs(mean(loud)) - 10;
  return toLufs(mean(loud.filter((p) => toLufs(p) > gate)));
}

function kShelf() {
  const k = Math.tan((Math.PI * 1681.974450955533) / SR);
  const vh = 10 ** (3.999843853973347 / 20);
  const vb = vh ** 0.4996667741545416;
  const q = 0.7071752369554196;
  const a0 = 1 + k / q + k * k;
  return [
    (vh + (vb * k) / q + k * k) / a0,
    (2 * (k * k - vh)) / a0,
    (vh - (vb * k) / q + k * k) / a0,
    (2 * (k * k - 1)) / a0,
    (1 - k / q + k * k) / a0,
  ];
}

function kHigh() {
  const k = Math.tan((Math.PI * 38.13547087602444) / SR);
  const q = 0.5003270373238773;
  const a0 = 1 + k / q + k * k;
  return [1, -2, 1, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0];
}

/** 循環版前瞻限幅器：先取視窗內最小增益，再平滑，所以不會有削波或抽動。 */
export function limit(bus, ceiling) {
  const length = bus[0].length;
  const half = Math.round(0.006 * SR);
  const need = new Float64Array(length);
  for (let i = 0; i < length; i += 1) {
    need[i] = Math.min(1, ceiling / Math.max(1e-9, Math.abs(bus[0][i]), Math.abs(bus[1][i])));
  }
  const held = new Float64Array(length).fill(1);
  for (let i = 0; i < length; i += 1) {
    if (need[i] < 1) {
      for (let k = -half; k <= half; k += 1) {
        const at = (i + k + length) % length;
        held[at] = Math.min(held[at], need[i]);
      }
    }
  }
  const gain = new Float64Array(length);
  let sum = 0;
  for (let k = -half; k <= half; k += 1) {
    sum += held[(k + length) % length];
  }
  for (let i = 0; i < length; i += 1) {
    gain[i] = sum / (half * 2 + 1);
    sum += held[(i + half + 1) % length] - held[(i - half + length) % length];
  }
  return bus.map((channel) => channel.map((v, i) => v * gain[i]));
}
