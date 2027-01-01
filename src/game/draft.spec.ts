import { rollDraft, weaponCandidates } from './draft';

const base = {
  weapons: { bunshot: 1 },
  boosts: {},
  activePower: 0,
  activeCooldown: 0,
  activeName: '可愛時間',
  powerLabel: '凍結時長',
  canReduceCooldown: true,
};

describe('draft', () => {
  it('always offers a boost and a weapon while both pools remain', () => {
    const choices = rollDraft(base, () => 0.2);
    expect(choices).toHaveLength(3);
    expect(choices.some((choice) => choice.kind === 'boost')).toBe(true);
    expect(choices.some((choice) => choice.kind === 'weapon')).toBe(true);
    expect(choices[0].tag.startsWith('能力')).toBe(true);
    expect(choices[1].tag.startsWith('武器')).toBe(true);
  });

  it('stops offering new weapons after six are owned', () => {
    const weapons = {
      bunshot: 1,
      needle: 1,
      starRing: 1,
      bubble: 1,
      boomerang: 1,
      honey: 1,
    };
    const ids = weaponCandidates(weapons).map((choice) => choice.id);
    expect(ids).toContain('weapon:honey');
    expect(ids).not.toContain('weapon:icicle');
    expect(ids).not.toContain('weapon:candyRain');
  });

  it('falls back to a heal card when every upgrade is maxed', () => {
    const choices = rollDraft({
      ...base,
      weapons: {
        bunshot: 6,
        needle: 6,
        starRing: 6,
        bubble: 6,
        boomerang: 6,
        honey: 6,
      },
      boosts: {
        might: 6,
        haste: 6,
        boots: 6,
        vitality: 6,
        magnet: 6,
        wisdom: 6,
        guard: 6,
      },
      activePower: 6,
      activeCooldown: 6,
    });
    expect(choices.some((choice) => choice.id === 'boost:heal')).toBe(true);
  });
});
