import { rollDraft, weaponCandidates } from './draft';

const base = {
  weapons: { bunshot: 1 },
  weaponElements: { bunshot: 'magic' as const },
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
    const ids = weaponCandidates(weapons, {}, () => 0).map((choice) => choice.id);
    expect(ids.some((id) => id.startsWith('weapon:honey:'))).toBe(true);
    expect(ids.some((id) => id.startsWith('weapon:icicle:'))).toBe(false);
    expect(ids.some((id) => id.startsWith('weapon:candyRain:'))).toBe(false);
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

  it('keeps the locked element when the same weapon is offered again', () => {
    const choices = weaponCandidates(
      { bunshot: 1, needle: 2 },
      { bunshot: 'fire', needle: 'ice' },
      () => 0.9,
    );
    const needle = choices.find((choice) => choice.name === '糖針');
    expect(needle?.tag).toBe('武器 · 冰 · Lv.3');
    expect(needle?.id).toBe('weapon:needle:ice');
  });

  it('tells the player what the next weapon level changes and marks levels 3 and 6', () => {
    const cardFor = (level: number) =>
      weaponCandidates({ honey: level }, { honey: 'magic' }).find(
        (card) => card.name === '蜂蜜滴',
      )!;
    expect(cardFor(0).milestone).toBeUndefined();
    expect(cardFor(1).milestone).toBeUndefined();
    expect(cardFor(1).description).toBe('每下傷害 6→7、範圍 +13%');
    expect(cardFor(2).milestone).toBe('leap');
    expect(cardFor(5).milestone).toBe('special');
    expect(cardFor(5).highlight).toContain('蜂蜜沼澤');
  });
});
