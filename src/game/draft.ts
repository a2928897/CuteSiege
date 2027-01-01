import { UpgradeChoice } from '../app/core/models';
import {
  ELEMENT_IDS,
  ELEMENTS,
  ElementId,
  MAX_ACTIVE_UPGRADE,
  MAX_SKILL_LEVEL,
  MAX_WEAPON_COUNT,
  SKILL_IDS,
  SKILLS,
  SkillId,
} from './catalog';
import {
  LEAP_LEVEL,
  MAX_WEAPON_LEVEL,
  WEAPON_IDS,
  WEAPONS,
  WeaponId,
  describeUpgrade,
} from './weapons';

export interface DraftState {
  weapons: Partial<Record<WeaponId, number>>;
  weaponElements: Partial<Record<WeaponId, ElementId>>;
  boosts: Partial<Record<SkillId, number>>;
  activePower: number;
  activeCooldown: number;
  activeName: string;
  powerLabel: string;
  canReduceCooldown: boolean;
}

type Rng = () => number;

export function ownedWeaponCount(weapons: Partial<Record<WeaponId, number>>): number {
  return WEAPON_IDS.filter((id) => (weapons[id] ?? 0) > 0).length;
}

export function rollElement(rng: Rng = Math.random): ElementId {
  return ELEMENT_IDS[Math.floor(rng() * ELEMENT_IDS.length)];
}

export function weaponCandidates(
  weapons: Partial<Record<WeaponId, number>>,
  weaponElements: Partial<Record<WeaponId, ElementId>>,
  rng: Rng = Math.random,
): UpgradeChoice[] {
  const owned = ownedWeaponCount(weapons);
  return WEAPON_IDS.flatMap((id) => {
    const level = weapons[id] ?? 0;
    if (level >= MAX_WEAPON_LEVEL) {
      return [];
    }
    if (level === 0 && owned >= MAX_WEAPON_COUNT) {
      return [];
    }
    const weapon = WEAPONS[id];
    const nextLevel = level + 1;
    const element = weaponElements[id] ?? rollElement(rng);
    return [
      {
        id: `weapon:${id}:${element}`,
        kind: 'weapon' as const,
        tag: `武器 · ${ELEMENTS[element].name} · Lv.${nextLevel}`,
        name: weapon.name,
        description: level === 0 ? weapon.description : describeUpgrade(id, nextLevel).join('、'),
        nextLevel,
        ...milestone(id, nextLevel),
        element,
      },
    ];
  });
}

function milestone(id: WeaponId, level: number): Pick<UpgradeChoice, 'milestone' | 'highlight'> {
  if (level === LEAP_LEVEL) {
    return { milestone: 'leap', highlight: '大幅強化' };
  }
  if (level === MAX_WEAPON_LEVEL) {
    const { name, description } = WEAPONS[id].special;
    return { milestone: 'special', highlight: `特殊能力「${name}」：${description}` };
  }
  return {};
}

export function boostCandidates(boosts: Partial<Record<SkillId, number>>): UpgradeChoice[] {
  return SKILL_IDS.flatMap((id) => {
    const level = boosts[id] ?? 0;
    if (id !== 'heal' && level >= MAX_SKILL_LEVEL) {
      return [];
    }
    const nextLevel = id === 'heal' ? 1 : level + 1;
    return [
      {
        id: `boost:${id}`,
        kind: 'boost' as const,
        tag: id === 'heal' ? '能力' : `能力 · Lv.${nextLevel}`,
        name: SKILLS[id].name,
        description: SKILLS[id].description,
        nextLevel,
      },
    ];
  });
}

export function activeCandidates(state: DraftState): UpgradeChoice[] {
  const choices: UpgradeChoice[] = [];
  if (state.activePower < MAX_ACTIVE_UPGRADE) {
    const nextLevel = state.activePower + 1;
    choices.push({
      id: 'active:power',
      kind: 'active',
      tag: '主動技',
      name: state.activeName,
      description: `${state.powerLabel} +10%。`,
      nextLevel,
    });
  }
  if (state.canReduceCooldown && state.activeCooldown < MAX_ACTIVE_UPGRADE) {
    choices.push({
      id: 'active:cooldown',
      kind: 'active',
      tag: '主動技',
      name: state.activeName,
      description: '冷卻 -10%。',
      nextLevel: state.activeCooldown + 1,
    });
  }
  return choices;
}

export function rollDraft(state: DraftState, rng: Rng = Math.random): UpgradeChoice[] {
  const boosts = boostCandidates(state.boosts);
  const weapons = weaponCandidates(state.weapons, state.weaponElements, rng);
  const actives = activeCandidates(state);
  const picked: UpgradeChoice[] = [];

  const take = (pool: UpgradeChoice[]) => {
    const open = pool.filter((choice) => !picked.some((item) => item.id === choice.id));
    if (open.length === 0) {
      return null;
    }
    const choice = open[Math.floor(rng() * open.length)];
    picked.push(choice);
    return choice;
  };

  take(boosts) ?? take(actives) ?? take(weapons);
  take(weapons) ?? take(actives) ?? take(boosts);

  const preferWeapon = rng() < 0.5;
  if (preferWeapon) {
    take(weapons) ?? take(actives) ?? take(boosts);
  } else {
    take(actives) ?? take(weapons) ?? take(boosts);
  }

  while (picked.length < 3) {
    if (!take(boosts) && !take(actives) && !take(weapons)) {
      break;
    }
  }

  if (picked.length === 0) {
    return boostCandidates({ heal: 0 }).slice(0, 1);
  }
  return picked;
}
