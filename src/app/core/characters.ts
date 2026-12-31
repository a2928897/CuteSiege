export interface CharacterDef {
  id: string;
  name: string;
  folder: string;
  sideFaces: 'left' | 'right';
  glow: number;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'tuanbao',
    name: '小白熊',
    folder: 'bear',
    sideFaces: 'right',
    glow: 0xffd6ea,
  },
  {
    id: 'bear-tan',
    name: '小棕熊',
    folder: 'bear-tan',
    sideFaces: 'left',
    glow: 0xffd08a,
  },
];

export const STARTER_CHARACTER_ID = 'tuanbao';

export function getCharacter(id: string | undefined): CharacterDef {
  return CHARACTERS.find((character) => character.id === id) ?? CHARACTERS[0];
}

export function characterAsset(character: CharacterDef, facing: 'front' | 'side' | 'back'): string {
  return `assets/characters/${character.folder}/${facing}.png`;
}
