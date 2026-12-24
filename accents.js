export const DEFAULT_ACCENT_ID = 'blue';

export const ACCENTS = [
  {
    id: 'blue',
    name: 'Blue',
    light: { primary: '#1D4ED8', onPrimary: '#FFFFFF' },
    dark: { primary: '#7DA2FF', onPrimary: '#0B1220' },
  },
  {
    id: 'violet',
    name: 'Violet',
    light: { primary: '#6D28D9', onPrimary: '#FFFFFF' },
    dark: { primary: '#A78BFA', onPrimary: '#0B1220' },
  },
  {
    id: 'teal',
    name: 'Teal',
    light: { primary: '#0F766E', onPrimary: '#FFFFFF' },
    dark: { primary: '#2DD4BF', onPrimary: '#0B1220' },
  },
  {
    id: 'emerald',
    name: 'Emerald',
    light: { primary: '#15803D', onPrimary: '#FFFFFF' },
    dark: { primary: '#4ADE80', onPrimary: '#0B1220' },
  },
  {
    id: 'amber',
    name: 'Amber',
    light: { primary: '#B45309', onPrimary: '#FFFFFF' },
    dark: { primary: '#FBBF24', onPrimary: '#0B1220' },
  },
  {
    id: 'rose',
    name: 'Rose',
    light: { primary: '#BE123C', onPrimary: '#FFFFFF' },
    dark: { primary: '#FB7185', onPrimary: '#0B1220' },
  },
  {
    id: 'graphite',
    name: 'Graphite',
    light: { primary: '#334155', onPrimary: '#FFFFFF' },
    dark: { primary: '#A8B5C7', onPrimary: '#0B1220' },
  },
];

export const ACCENT_IDS = ACCENTS.map((a) => a.id);

export function getAccentById(id) {
  return ACCENTS.find((a) => a.id === id) || ACCENTS[0];
}
