// theme.js — VESTA's colours. Two palettes:
//   light mode = Sunburst (#F8C61E yellow on a light page, Midnight text)
//   dark mode  = Midnight (#252C37 page, white text, yellow highlights)
// The app starts in light mode; Settings → Dark mode switches it. Every screen takes its colours from here.
import { StyleSheet } from 'react-native';

export const SUNBURST = '#F8C61E';
export const MIDNIGHT = '#252C37';

const palettes = {
  light: {
    bg: '#f2f1ed', // page background
    card: '#ffffff', // cards and list rows
    surface: '#ffffff', // small round buttons, text boxes
    line: '#ebe8df', // thin dividers inside cards
    border: '#e2dfd5', // text box borders
    text: MIDNIGHT,
    muted: '#6b7280',
    placeholder: '#9ca3af',
    accent: SUNBURST, // VESTA yellow
    onAccent: MIDNIGHT, // text and icons on yellow
    accentSoft: '#fdf1c7', // pale yellow (badges, highlights)
    accentMid: '#fbdc6b', // middle yellow (charts)
    accentText: '#7a5c00', // dark yellow text on pale yellow
    dark: MIDNIGHT, // tab bar, dark buttons
    onDark: '#ffffff', // text and icons on dark
    good: '#22a35a',
    bad: '#c62828',
    track: '#ece9e0', // empty part of progress bars
    switchOff: '#d1d5db',
    photo: '#e5e3dc', // grey box while a photo loads
    backdrop: 'rgba(0,0,0,0.35)',
  },
  dark: {
    bg: MIDNIGHT,
    card: '#2f3845',
    surface: '#3a4352',
    line: '#3a4352',
    border: '#46505f',
    text: '#f3f4f6',
    muted: '#9aa3b0',
    placeholder: '#7d8694',
    accent: SUNBURST,
    onAccent: MIDNIGHT,
    accentSoft: '#3d3a2a', // dark yellow tint
    accentMid: '#c9a019',
    accentText: SUNBURST,
    dark: '#171c24', // tab bar, a step darker than the page
    onDark: '#f3f4f6',
    good: '#34c46e',
    bad: '#ef5350',
    track: '#3a4352',
    switchOff: '#4b5563',
    photo: '#3a4352',
    backdrop: 'rgba(0,0,0,0.55)',
  },
};

// `colors` is one object that every file imports. When the mode changes, applyScheme()
// copies the other palette into it and the root layout redraws the app.
export let scheme = 'light';
export const colors = { ...palettes[scheme] };

// Big yellow cards (Home week card, Analytics total card). Same in both modes.
export const heroGradient = ['#fcdc5c', SUNBURST, '#f0b90b'];

let version = 0;
export function applyScheme(next) {
  const s = next === 'dark' ? 'dark' : 'light';
  if (s === scheme) return;
  scheme = s;
  Object.assign(colors, palettes[s]);
  version += 1;
}

// themedStyles(() => ({...})) works like StyleSheet.create, but the styles are rebuilt
// after a light/dark switch, so they pick up the new colours.
export function themedStyles(make) {
  let built = null;
  let builtFor = -1;
  return new Proxy(
    {},
    {
      get(_, key) {
        if (builtFor !== version) {
          built = StyleSheet.create(make());
          builtFor = version;
        }
        return built[key];
      },
    }
  );
}

// The seven PPE items VESTA checks. `type` is what the detector writes in violations.type,
// `item` is what is stored in settings.required_items.
export const ITEMS = [
  { item: 'helmet', type: 'no helmet', label: 'Helmet', icon: 'construct-outline' },
  { item: 'vest', type: 'no vest', label: 'Safety vest', icon: 'shirt-outline' },
  { item: 'glasses', type: 'no glasses', label: 'Glasses', icon: 'glasses-outline' },
  { item: 'gloves', type: 'no gloves', label: 'Gloves', icon: 'hand-left-outline' },
  { item: 'shoes', type: 'no shoes', label: 'Safety shoes', icon: 'footsteps-outline' },
  { item: 'earmuffs', type: 'no earmuffs', label: 'Earmuffs', icon: 'ear-outline' },
  { item: 'face guard', type: 'no face guard', label: 'Face guard', icon: 'shield-outline' },
];

const byType = Object.fromEntries(ITEMS.map((i) => [i.type, i]));

// "no helmet" -> "No helmet"
export const typeLabel = (type) => (byType[type] ? `No ${byType[type].label.toLowerCase()}` : type);
export const typeItem = (type) => byType[type];
