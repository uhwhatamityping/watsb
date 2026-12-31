/* Biome palettes and background keys for the four worlds. */
window.WREN_DATA = window.WREN_DATA || {};
// ================= WORLDS =================
const ICE = ['#f4fdff', '#a8e2ff', '#5aa6dc'];
const WORLDS = [
  { key: 'meadow', name: 'Mossbell Meadow', sky: ['#7fb8ff', '#ffd2b0'], haze: 'rgba(255,214,180,0.30)', top: ['#a6f05a', '#62c23c', '#2f7d2a'], dirt: ['#9b6a3f', '#74492a', '#4c2c18'], speck: '#c8996a', plat: ['#e9b06a', '#b5763e', '#6e4220'], far: 'bg1_far', mid: 'bg1_mid', props: 'props1', walk: 'en_beetle', fly: 'en_bee', amb: '#fff3a0', night: 0, music: 'meadow' },
  { key: 'dunes', name: 'Saltglass Dunes', sky: ['#ff8a5c', '#ffd27a'], haze: 'rgba(255,170,110,0.30)', top: ['#ffe9a8', '#f4c25a', '#c4862e'], dirt: ['#e0904a', '#b5652f', '#7a3c1c'], speck: '#ffcf96', plat: ['#f6c486', '#c88446', '#7c4520'], far: 'bg2_far', mid: 'bg2_mid', props: 'props2', walk: 'en_skink', fly: 'en_wisp', amb: '#ffd99a', night: 0, music: 'dunes' },
  { key: 'peaks', name: 'Frostvane Peaks', sky: ['#0e1640', '#3a4f8f'], haze: 'rgba(120,150,220,0.26)', top: ['#ffffff', '#dbeeff', '#9cc0e8'], dirt: ['#5c77a6', '#435a88', '#2a395f'], speck: '#89a5d4', plat: ['#b3c6e6', '#7189b8', '#44567f'], far: 'bg3_far', mid: 'bg3_mid', props: 'props3', walk: 'en_frost', fly: 'en_bat', amb: '#ffffff', night: 1, music: 'peaks' },
  { key: 'cloud', name: 'Cloudloft Ruins', sky: ['#4fc3ff', '#e6f8ff'], haze: 'rgba(255,255,255,0.30)', top: ['#ffffff', '#eef2ff', '#c4cfe8'], dirt: ['#e2dcf0', '#bdb3d4', '#857aa3'], speck: '#f6f2ff', plat: ['#fbf6ea', '#d6cdb6', '#9a8f78'], far: 'bg4_far', mid: 'bg4_mid', props: null, walk: 'en_gale', fly: 'en_gale', amb: '#ffffff', night: 0, music: 'cloud' }
];
// Each bell is tuned to its own note and colour. The game reads these when the
// goal bell swings and Wren's lantern echoes the last bell rung.
const BELL_COLORS = ['#ffd65a', '#b8f06a', '#6fe8c0', '#ffb56b', '#fff0a8', '#ff9d5c', '#ffc46b', '#ff8fb0', '#e8c8ff', '#ff7a6b', '#9fd8ff', '#7fb8ff', '#9fe8ff', '#b8a8ff', '#e2c8ff', '#7ff6e8'];
const BELL_WORLD_COLORS = ['#ffd65a', '#ff9d5c', '#9fd8ff', '#7ff6e8'];
window.WREN_DATA.ICE = ICE;
window.WREN_DATA.WORLDS = WORLDS;
window.WREN_DATA.BELL_COLORS = BELL_COLORS;
window.WREN_DATA.BELL_WORLD_COLORS = BELL_WORLD_COLORS;
