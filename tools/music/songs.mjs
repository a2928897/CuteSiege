/**
 * 三首曲子的樂譜。旋律寫法：「音名八度:拍數」，省略拍數就是半拍，r 是休止，| 分小節。
 * 三首共用同一組 C 大調／A 小調音，交叉淡化時不會打架。
 */

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const CHORDS = {
  C: 'C E G',
  Cmaj7: 'C E G B',
  Dm: 'D F A',
  Dm7: 'D F A C',
  E: 'E G# B',
  Em: 'E G B',
  Em7: 'E G B D',
  F: 'F A C',
  Fmaj7: 'F A C E',
  G: 'G B D',
  G7: 'G B D F',
  Am: 'A C E',
  Am7: 'A C E G',
  Bb: 'A# D F',
};

const pitchClass = (name) => STEPS[name[0]] + (name[1] === '#' ? 1 : 0);

function toMidi(note) {
  const octave = Number(note.at(-1));
  return 12 * (octave + 1) + pitchClass(note);
}

function melody(text, startBar) {
  return text.split('|').flatMap((bar, index) => {
    let beat = 0;
    const notes = [];
    for (const token of bar.trim().split(/\s+/)) {
      const [name, length] = token.split(':');
      const beats = length ? Number(length) : 0.5;
      if (name !== 'r') {
        notes.push({ beat: (startBar + index) * 4 + beat, beats, midi: toMidi(name) });
      }
      beat += beats;
    }
    if (Math.abs(beat - 4) > 1e-9) {
      throw new Error(`小節拍數不是 4：「${bar.trim()}」= ${beat}`);
    }
    return notes;
  });
}

/** 「F/G」表示一小節內前後各兩拍。 */
function chordLine(text, startBar) {
  return text.split('|').flatMap((bar, index) => {
    const names = bar.trim().split('/');
    const beats = 4 / names.length;
    return names.map((name, k) => {
      const tones = CHORDS[name].split(' ').map(pitchClass);
      return { beat: (startBar + index) * 4 + k * beats, beats, tones, root: tones[0] };
    });
  });
}

/** 每個和弦音都放到離 center 最近的八度，和弦之間自然平順。 */
function voicing(tones, center) {
  return tones.map((pc) => center + ((((pc - center) % 12) + 18) % 12) - 6).sort((a, b) => a - b);
}

const bassNote = (root, low = 36) => low + ((((root - low) % 12) + 12) % 12);

class Song {
  constructor(bars) {
    this.bars = bars;
    this.parts = {};
    this.chords = [];
    this.tunes = [];
  }

  add(part, notes) {
    (this.parts[part] ??= []).push(...notes);
  }

  tune(part, text, bar, { shift = 0, vel = 1, length = 1 } = {}) {
    const notes = melody(text, bar);
    this.tunes.push(...notes);
    this.add(
      part,
      notes.map((n) => ({ ...n, midi: n.midi + shift, beats: n.beats * length, vel })),
    );
  }

  harmony(text, bar) {
    const line = chordLine(text, bar);
    this.chords.push(...line);
    return line;
  }

  pad(chords, { center = 60, vel = 1 } = {}) {
    for (const chord of chords) {
      for (const midi of voicing(chord.tones, center)) {
        this.add('padA', [{ beat: chord.beat, beats: chord.beats * 0.96, midi, vel }]);
        this.add('padB', [{ beat: chord.beat, beats: chord.beats * 0.96, midi, vel }]);
      }
    }
  }

  /** pattern 每個字是一個 step 拍：數字選第幾個和弦音，- 是空拍。 */
  arp(part, chords, pattern, { step = 0.5, center = 64, vel = 1, beats = step } = {}) {
    for (const chord of chords) {
      const base = voicing(chord.tones, center);
      const notes = [...base, ...base.map((m) => m + 12)];
      for (let i = 0; i * step < chord.beats - 1e-9; i += 1) {
        const mark = pattern[(i + Math.round((chord.beat % 4) / step)) % pattern.length];
        if (mark !== '-') {
          if (notes[Number(mark)] === undefined) {
            throw new Error(`琶音 ${pattern} 超出和弦音數`);
          }
          this.add(part, [
            {
              beat: chord.beat + i * step,
              beats,
              midi: notes[Number(mark)],
              vel: vel * (i % 2 ? 0.8 : 1),
            },
          ]);
        }
      }
    }
  }

  /** pattern 每格一個十六分音符：R 根音、O 高八度、5 五度。 */
  bass(part, chords, pattern, { beats = 0.4, vel = 1 } = {}) {
    for (const chord of chords) {
      const root = bassNote(chord.root);
      for (let i = 0; i < chord.beats * 4; i += 1) {
        const mark = pattern[(i + Math.round((chord.beat % 4) * 4)) % pattern.length];
        const offset = { R: 0, O: 12, 5: 7 }[mark];
        if (offset !== undefined) {
          this.add(part, [
            { beat: chord.beat + i / 4, beats, midi: root + offset, vel: vel * (i % 4 ? 0.85 : 1) },
          ]);
        }
      }
    }
  }

  /** pattern 每格一個十六分音符：X 重、x 一般、o 輕。 */
  drum(part, fromBar, bars, pattern, vel = 1) {
    for (let i = 0; i < bars * 16; i += 1) {
      const level = { X: 1, x: 0.72, o: 0.42 }[pattern[i % pattern.length]];
      if (level) {
        this.add(part, [{ beat: fromBar * 4 + i / 4, vel: level * vel }]);
      }
    }
  }

  hit(part, bar, beat, vel = 1, beats) {
    this.add(part, [{ beat: bar * 4 + beat, vel, beats }]);
  }
}

function lobby() {
  const song = new Song(32);
  const themeChords = 'Cmaj7 | Am7 | Dm7 | G7 | Em7 | Am7 | Dm7/G7 | Cmaj7';
  const theme =
    'G5:1 E5 G5 A5:1 G5:1 | E5:1.5 D5 C5:1 r:1 | D5:1 F5 A5 G5:1 F5:1 | D5:2 r:1 B4 D5 |' +
    'D5:1 E5 G5 B5:1 G5:1 | A5:1.5 G5 E5:1 r:1 | F5:1 E5 D5 B4:1 D5:1 | C5:2 r:2';
  const answer =
    'G5:1 E5 G5 A5:1 G5:1 | E5:1.5 D5 C5:1 E5:1 | F5 A5 C6:1 A5:1 F5:1 | G5:2 r:1 D5 F5 |' +
    'G5:1 B5 G5 E5:1 G5:1 | C6:1.5 A5 E5:1 r:1 | A5 F5 D5 F5 G5 F5 D5 B4 | C5:3 r:1';

  const a = song.harmony(themeChords, 0);
  song.tune('musicBox', theme, 0);
  const a2 = song.harmony(themeChords, 8);
  song.tune('musicBox', answer, 8);
  const b = song.harmony('Fmaj7 | Em7 | Dm7 | Cmaj7 | Fmaj7 | Em7/Am7 | Dm7 | G7', 16);
  song.tune(
    'flute',
    'A5:2 C6:1 A5:1 | G5:2 r E5 G5:1 | F5:1.5 E5 D5:1 F5:1 | E5:3 r:1 |' +
      'A5:1 B5 C6 D6:1 C6:1 | B5:1 G5:1 A5:1 G5:1 | F5:1 G5 A5 C6:1 A5:1 | G5:3 r:1',
    16,
  );
  const c = song.harmony('Am7 | Em7 | Fmaj7 | Cmaj7 | Am7 | Em7 | Dm7 | G7', 24);
  song.tune(
    'musicBox',
    'C6:2 r:1 A5:1 | B5:2 r:1 G5:1 | A5:1 C6:1 A5:2 | G5:2 r:2 | C6:2 r:1 A5:1 | G5:1 B5:1 G5:2 | F5:1 A5:1 D5:1 F5:1 | G5:2 D5:1 r:1',
    24,
    { vel: 0.85 },
  );

  song.pad([...a, ...a2], { vel: 0.9 });
  song.pad(b, { vel: 1.05 });
  song.pad(c, { vel: 1.1 });
  song.arp('pluck', a, '0-213-21', { center: 60, beats: 1 });
  song.arp('pluck', a2, '02132132', { center: 60, beats: 1 });
  song.arp('pluck', b, '0-2-1-3-', { center: 60, beats: 1 });
  song.arp('pluck', c, '0-1-2-3-', { center: 60, beats: 1, vel: 0.9 });
  song.arp('marimba', a2, '---4--5-', { center: 64, vel: 0.7 });
  song.arp('marimba', b, '-5-4-5-6', { center: 62, vel: 0.8 });
  song.bass('softBass', a, 'R-------5-----R-', { beats: 1.4 });
  song.bass('softBass', a2, 'R-------5-----R-', { beats: 1.4 });
  song.bass('softBass', b, 'R-----R-5-------', { beats: 1.3 });
  song.bass('softBass', c, 'R---------------', { beats: 3.4 });

  song.drum('softKick', 0, 24, 'x-------x-o-----');
  song.drum('rim', 8, 16, '----o-------o---');
  song.drum('shaker', 0, 24, 'o-x-o-x-o-x-o-x-');
  song.drum('shaker', 24, 8, '--o---o---o---o-');
  song.drum('softKick', 28, 4, 'x-------x-------');
  return song;
}

const BATTLE_THEME_HEAD =
  'G5 G5 E5 G5 A5 G5 E5:1 | D5 E5 G5 D5:1 r B4 D5 | C5 E5 A5 A5 B5 A5 E5:1 | F5 E5 F5 A5:1.5 r:1 |';
const BATTLE_THEME = `${BATTLE_THEME_HEAD} G5 G5 E5 G5 C6 B5 A5 G5 | B5 A5 G5 D5:1.5 r:1 | A5 A5 G5 F5 G5 F5 D5 B4 | C5:1 E5 G5 C6:1 r:1`;
const BATTLE_THEME_2 = `${BATTLE_THEME_HEAD} E5 G5 C6 G5 A5 G5 E5 G5 | D5 G5 B5 G5 A5:1 G5 D5 | F5 A5 C6 A5 B5 A5 G5 D5 | C6:1.5 G5 E5:1 r:1`;
const BATTLE_CHORDS = 'C | G | Am | F | C | G | F/G | C';

function battle() {
  const song = new Song(64);
  const bounce = 'R---O-R-R---O-5-';
  const drums = (
    bar,
    bars,
    { kick = 'X---X---X---X---', snare = '----X-------X--o', hat = 'o-x-o-x-o-x-o-x-' } = {},
  ) => {
    song.drum('kick', bar, bars, kick);
    song.drum('snare', bar, bars, snare);
    song.drum('hat', bar, bars, hat);
  };
  const fill = (bar) => {
    [
      ['snare', 2, 0.7],
      ['snare', 2.5, 0.7],
      ['tomHigh', 3, 0.9],
      ['tomHigh', 3.25, 0.7],
      ['tomLow', 3.5, 1],
      ['tomLow', 3.75, 0.8],
    ].forEach(([part, beat, vel]) => song.hit(part, bar, beat, vel));
  };

  const s1 = song.harmony(BATTLE_CHORDS, 0);
  song.tune('lead', BATTLE_THEME, 0, { length: 0.85 });
  song.arp('marimba', s1, '-1-2-1-2', { center: 64, vel: 0.9 });
  song.bass('bass', s1, bounce);
  drums(0, 8);
  song.hit('crash', 0, 0, 0.8);

  const s2 = song.harmony(BATTLE_CHORDS, 8);
  song.tune('lead', BATTLE_THEME_2, 8, { length: 0.85 });
  song.tune('musicBox', BATTLE_THEME_2, 8, { vel: 0.5 });
  song.arp('marimba', s2, '01213121', { center: 64, vel: 0.8 });
  song.pad(s2, { vel: 0.8 });
  song.bass('bass', s2, bounce);
  drums(8, 8, { hat: 'o-xoo-xoo-xoo-xo' });
  song.drum('clap', 8, 8, '----x-------x---');
  fill(15);

  const s3 = song.harmony('Am | Em | F | C | Am | Em | Dm | G', 16);
  song.tune(
    'flute',
    'A5:1.5 B5 C6:2 | B5:1.5 A5 G5:2 | A5:1.5 G5 F5:1 A5:1 | G5:3 r:1 | C6:1.5 B5 A5:1 C6:1 | B5:1 G5:1 E5:1 G5:1 | F5:1 A5:1 D6:1 C6:1 | B5:2 D6:1 r:1',
    16,
  );
  song.arp('marimba', s3, '0121314131210121', { step: 0.25, center: 62, vel: 0.75 });
  song.pad(s3, { vel: 1 });
  song.bass('bass', s3, 'R-----R---R-5---', { beats: 0.55 });
  drums(16, 8, { kick: 'X-----x-X-------', snare: '----X-------X---' });

  const s4 = song.harmony(BATTLE_CHORDS, 24);
  song.tune('marimba', BATTLE_THEME, 24, { vel: 1.5 });
  song.arp('pluck', s4, '--12--12', { center: 62, beats: 0.6 });
  song.bass('bass', s4, 'R-------5-------', { beats: 0.8, vel: 0.9 });
  drums(24, 8, { kick: 'x-------x-------', snare: '----------------', hat: 'o---o---o---o---' });
  song.drum('rim', 24, 8, '----x-------x---', 1);
  song.drum('shaker', 24, 8, 'o-x-o-x-o-x-o-x-');
  fill(31);

  const s5 = song.harmony('F | C | Dm | Bb | F | C | Bb | C', 32);
  song.tune(
    'lead',
    'C6:.75 A5:.75 F5 A5:1 C6:1 | G5:.75 E5:.75 G5 C6:1 r:1 | A5:.75 F5:.75 A5 D6:1 C6:1 | A#5:1.5 A5 G5:1 r:1 |' +
      'C6:.75 A5:.75 F5 A5:1 C6:1 | E6:.75 D6:.75 C6 G5:1 r:1 | D6:.75 A#5:.75 D6 C6 A#5 A5 G5 | C6:2 G5:1 r:1',
    32,
    { length: 0.85 },
  );
  song.arp('pluck', s5, '0-12-12-', { center: 62, beats: 0.6 });
  song.pad(s5, { vel: 0.8 });
  song.bass('bass', s5, 'R-----R---R---5-', { beats: 0.5 });
  drums(32, 8, { kick: 'X-----X---X-----' });
  song.hit('crash', 32, 0, 0.8);

  const s6 = song.harmony('Bb | C | Am | Dm | Bb | C | F | C', 40);
  const s6Tune =
    'A#5 D6 A#5 F5 A#5:1 D6:1 | C6 E6 C6 G5 C6:1 r:1 | A5 C6 A5 E5 A5:1 C6:1 | D6:1.5 C6 A5:1 r:1 |' +
    'A#5 D6 A#5 F5 G5:1 A#5:1 | C6 G5 E5 G5 C6:1 D6:1 | C6:1.5 A5 F5:1 A5:1 | G5:2 r:2';
  song.tune('musicBox', s6Tune, 40, { vel: 0.9 });
  song.tune('lead', s6Tune, 40, { shift: -12, vel: 0.75, length: 0.7 });
  song.arp('marimba', s6, '-1-2-1-3', { center: 64, vel: 0.9 });
  song.pad(s6, { vel: 1 });
  song.bass('bass', s6, bounce);
  drums(40, 7, { hat: 'o-xoo-xoo-xoo-xo' });
  song.drum('clap', 40, 7, '----x-------x---');
  song.hit('kick', 47, 0, 1);
  song.hit('crash', 47, 0, 0.5);

  const s7 = song.harmony('Am | F | C | G | Am | F | G | G', 48);
  song.tune(
    'musicBox',
    'E5:1 A5:1 C6:1 B5:1 | A5:2 G5 F5 C5:1 | E5:1 G5:1 E5:1 D5:1 | D5:2 B4:1 D5:1 | C5:1 E5:1 A5:1 C6:1 | C6:1 A5:1 F5:1 A5:1 | B5:1 A5:1 G5:1 D5:1 | D5 E5 G5 A5 B5 A5 G5 B5',
    48,
  );
  song.pad(s7, { vel: 1.25 });
  song.arp('pluck', s7.slice(4), '01213121', { center: 62, beats: 0.6, vel: 0.9 });
  song.bass('bass', s7, 'R---------------', { beats: 3, vel: 0.8 });
  song.drum('shaker', 48, 8, 'o-x-o-x-o-x-o-x-');
  song.drum('kick', 52, 3, 'x-------x-------');
  song.drum('kick', 55, 1, 'x---x---x---x---');
  song.drum('snare', 54, 1, '--------o---o---');
  song.drum('snare', 55, 1, 'o-o-o-o-oooxxxxX');
  song.hit('riser', 54, 0, 1, 8);

  const s8 = song.harmony('C | G | Am | F | C | G | F/G | C/G', 56);
  song.tune('lead', BATTLE_THEME.replace(/\|[^|]*$/, '| C5:1 E5 G5 B5:1 D5:1'), 56, {
    length: 0.85,
  });
  song.arp('musicBox', s8, '5-4-5-3-', { center: 68, vel: 0.4 });
  song.arp('marimba', s8, '01213121', { center: 60, vel: 0.8 });
  song.pad(s8, { vel: 0.9 });
  song.bass('bass', s8, bounce);
  drums(56, 8, { hat: 'o-xoo-xoo-xoo-xo' });
  song.drum('clap', 56, 8, '----x-------x---');
  song.hit('crash', 56, 0, 0.9);
  fill(63);
  return song;
}

function boss() {
  const song = new Song(32);
  const gallop = 'R-RRR-RRR-RRR-R5';
  const themeA =
    'E5 E5 C5 E5 F5 E5 C5:1 | A4 C5 E5 A5 G5:1 E5:1 | F5 F5 C5 F5 A5:1 F5:1 | G#5:1.5 B5 E5:1 r:1 |' +
    'E5 E5 C5 E5 A5 G5 E5 C5 | A4 C5 E5 A5 C6:1 A5:1 | D6 C6 A5 F5 D5:1 F5:1 | E5:1.5 G#5 B5:1 r:1';
  const stabs = 'X--x--X---X-----';
  const stab = (chords, vel = 1) => {
    for (const chord of chords) {
      for (let i = 0; i < chord.beats * 4; i += 1) {
        const level = { X: 1, x: 0.75 }[stabs[i]];
        if (level) {
          const notes = voicing(chord.tones, 55).map((midi) => ({
            beat: chord.beat + i / 4,
            beats: 0.3,
            midi,
            vel: vel * level,
          }));
          song.add('brass', notes);
        }
      }
    }
  };
  const drums = (bar, bars, hat = 'x-oox-oox-oox-oo') => {
    song.drum('kick', bar, bars, 'X---X-x-X---X-x-');
    song.drum('snare', bar, bars, '----X--o----X-o-');
    song.drum('hat', bar, bars, hat);
  };
  const fill = (bar) => {
    for (let i = 0; i < 8; i += 1) {
      song.hit(i < 4 ? 'tomHigh' : 'tomLow', bar, 2 + i / 4, 0.7 + i * 0.04);
    }
  };

  const a = song.harmony('Am | Am | F | E | Am | Am | Dm | E', 0);
  song.tune('lead', themeA, 0, { length: 0.8 });
  song.bass('bass', a, gallop, { beats: 0.2 });
  stab(a);
  drums(0, 8);
  song.hit('crash', 0, 0, 1);
  fill(7);

  const b = song.harmony('F | G | Am | Am | F | G | E | E', 8);
  song.tune(
    'flute',
    'C6:2 A5:1 F5:1 | B5:2 G5:1 D5:1 | C6:1.5 B5 A5:2 | E5:1 A5:1 C6:1 B5:1 | C6:2 A5:1 C6:1 | D6:2 B5:1 G5:1 | B5:1.5 C6 B5:1 G#5:1 | E5:2 r:2',
    8,
  );
  song.arp('marimba', b, '0123432101234321', { step: 0.25, center: 60, vel: 0.9 });
  song.pad(b, { center: 57, vel: 1.1 });
  song.bass('bass', b, 'R-R-R-R-R-R-R-O-', { beats: 0.3 });
  drums(8, 8, 'o-x-o-x-o-x-o-x-');
  song.hit('crash', 8, 0, 0.7);
  fill(15);

  const a2 = song.harmony('Am | Am | F | E | Am | Am | Dm | E', 16);
  song.tune('lead', themeA, 16, { length: 0.8 });
  song.tune('musicBox', themeA, 16, { shift: 12, vel: 0.35 });
  song.arp('marimba', a2, '0121012101210121', { step: 0.25, center: 64, vel: 0.7 });
  song.bass('bass', a2, gallop, { beats: 0.2 });
  song.pad(a2, { center: 57, vel: 0.8 });
  stab(a2, 0.9);
  drums(16, 8);
  song.drum('clap', 16, 8, '----x-------x---');
  song.hit('crash', 16, 0, 1);

  const c = song.harmony('Dm | Am | E | Am | Dm | Am | F | E', 24);
  song.tune(
    'lead',
    'F5 A5 D6 A5 F5 A5 D6:1 | E5 A5 C6 A5 E5 A5 C6:1 | E5 G#5 B5 G#5 E5 G#5 B5:1 | A5:1.5 B5 C6:1 r:1 |' +
      'D6 C6 A5 C6 D6:1 A5:1 | C6 B5 A5 B5 C6:1 E5:1 | A5:1 C6:1 A5:1 F5:1 | G#5 B5 G#5 E5 G#5:1 B5:1',
    24,
    { length: 0.75, vel: 0.95 },
  );
  song.pad(c, { center: 57, vel: 1 });
  song.bass('bass', c, 'R-R-R-R-R-R-R-5-', { beats: 0.3 });
  stab(c, 0.8);
  song.drum('kick', 24, 8, 'X-----X-X-----X-');
  song.drum('snare', 24, 7, '----X-------X---');
  song.drum('tomLow', 24, 7, '--x---x-----x-xx', 0.7);
  song.drum('hat', 24, 8, 'o-o-o-o-o-o-o-o-');
  song.drum('snare', 31, 1, 'o-o-o-o-ooxxxxXX');
  song.hit('riser', 30, 0, 0.9, 8);
  return song;
}

/**
 * 每個聲部用響度（LUFS）定位，不用猜增益；echo、reverb 是送出量。
 * swing 把反拍往後推，單位是拍。
 */
export const SONGS = {
  lobby: {
    compose: lobby,
    swing: 0.07,
    target: -19,
    echoBeats: 0.75,
    mix: {
      musicBox: { lufs: -20, pan: 0.12, echo: 0.3, reverb: 0.3 },
      flute: { lufs: -20.5, pan: -0.08, echo: 0.22, reverb: 0.34 },
      marimba: { lufs: -28, pan: 0.45, echo: 0.2, reverb: 0.25 },
      pluck: { lufs: -24, pan: -0.35, echo: 0, reverb: 0.16 },
      padA: { lufs: -32, pan: -0.8, echo: 0, reverb: 0.35 },
      padB: { lufs: -32, pan: 0.8, echo: 0, reverb: 0.35 },
      softBass: { lufs: -25, pan: 0, echo: 0, reverb: 0 },
      softKick: { lufs: -28, pan: 0, echo: 0, reverb: 0.04 },
      rim: { lufs: -36, pan: 0.25, echo: 0, reverb: 0.3 },
      shaker: { lufs: -36, pan: -0.3, echo: 0, reverb: 0.1 },
    },
  },
  battle: {
    compose: battle,
    swing: 0,
    target: -16.5,
    echoBeats: 0.75,
    mix: {
      lead: { lufs: -20, pan: 0, echo: 0.2, reverb: 0.16 },
      flute: { lufs: -20, pan: 0, echo: 0.22, reverb: 0.28 },
      musicBox: { lufs: -23, pan: 0.25, echo: 0.24, reverb: 0.26 },
      marimba: { lufs: -24, pan: -0.35, echo: 0.1, reverb: 0.14 },
      pluck: { lufs: -25, pan: 0.4, echo: 0, reverb: 0.14 },
      padA: { lufs: -31, pan: -0.85, echo: 0, reverb: 0.25 },
      padB: { lufs: -31, pan: 0.85, echo: 0, reverb: 0.25 },
      bass: { lufs: -22.5, pan: 0, echo: 0, reverb: 0 },
      kick: { lufs: -22, pan: 0, echo: 0, reverb: 0.02 },
      snare: { lufs: -25, pan: 0.04, echo: 0, reverb: 0.14 },
      clap: { lufs: -30, pan: -0.1, echo: 0, reverb: 0.2 },
      hat: { lufs: -34, pan: 0.3, echo: 0, reverb: 0.03 },
      rim: { lufs: -31, pan: 0.2, echo: 0, reverb: 0.2 },
      shaker: { lufs: -35, pan: -0.35, echo: 0, reverb: 0.06 },
      tomHigh: { lufs: -25, pan: 0.3, echo: 0, reverb: 0.15 },
      tomLow: { lufs: -24, pan: -0.3, echo: 0, reverb: 0.15 },
      crash: { lufs: -32, pan: 0.2, echo: 0, reverb: 0.2 },
      riser: { lufs: -33, pan: 0, echo: 0, reverb: 0.2 },
    },
  },
  boss: {
    compose: boss,
    swing: 0,
    target: -15.5,
    echoBeats: 0.75,
    mix: {
      lead: { lufs: -19.5, pan: 0, echo: 0.16, reverb: 0.16 },
      flute: { lufs: -19.5, pan: 0, echo: 0.2, reverb: 0.26 },
      musicBox: { lufs: -28, pan: 0.3, echo: 0.2, reverb: 0.26 },
      marimba: { lufs: -24.5, pan: -0.35, echo: 0.06, reverb: 0.12 },
      brass: { lufs: -24, pan: 0.15, echo: 0, reverb: 0.2 },
      padA: { lufs: -29, pan: -0.85, echo: 0, reverb: 0.22 },
      padB: { lufs: -29, pan: 0.85, echo: 0, reverb: 0.22 },
      bass: { lufs: -21, pan: 0, echo: 0, reverb: 0 },
      kick: { lufs: -20.5, pan: 0, echo: 0, reverb: 0.02 },
      snare: { lufs: -23.5, pan: 0.04, echo: 0, reverb: 0.14 },
      clap: { lufs: -29, pan: -0.1, echo: 0, reverb: 0.2 },
      hat: { lufs: -33, pan: 0.3, echo: 0, reverb: 0.03 },
      tomHigh: { lufs: -24, pan: 0.3, echo: 0, reverb: 0.15 },
      tomLow: { lufs: -24, pan: -0.3, echo: 0, reverb: 0.15 },
      crash: { lufs: -31, pan: 0.2, echo: 0, reverb: 0.2 },
      riser: { lufs: -32, pan: 0, echo: 0, reverb: 0.2 },
    },
  },
};

/** 一拍以上的旋律音若和當下和弦音差半音，聽起來會刺耳，直接擋下。 */
export function findClashes(song) {
  const clashes = [];
  for (const note of song.tunes) {
    if (note.beats < 1) {
      continue;
    }
    const chord = song.chords.find(
      (c) => note.beat >= c.beat - 1e-9 && note.beat < c.beat + c.beats - 1e-9,
    );
    const pc = note.midi % 12;
    if (!chord.tones.includes(pc) && chord.tones.some((tone) => (pc - tone + 12) % 12 === 1)) {
      clashes.push(`第 ${Math.floor(note.beat / 4) + 1} 小節第 ${(note.beat % 4) + 1} 拍`);
    }
  }
  return clashes;
}
