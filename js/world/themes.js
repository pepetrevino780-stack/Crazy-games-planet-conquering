// World themes: terrain rules, generator settings and pixel palettes.
// Add a world by adding an entry here; nothing else in the engine needs to
// know about it.

// Gameplay terrain. `cost` multiplies the troops an attack spends to take a
// tile; `defense` multiplies what a defender's garrison is worth there.
export const T = { DEEP: 0, SHALLOW: 1, PLAINS: 2, WILD: 3, HIGHLAND: 4, MOUNTAIN: 5, RIVER: 6, VOLCANO: 7, RUINS: 8 };

export const TERRAIN = [
  { id: 'deep', water: true, cost: Infinity, defense: 1 },
  { id: 'shallow', water: true, cost: Infinity, defense: 1 },
  { id: 'plains', cost: 1, defense: 1 },
  { id: 'wild', cost: 1.35, defense: 1.1 },
  { id: 'highland', cost: 1.7, defense: 1.25 },
  { id: 'mountain', cost: 3.2, defense: 1.6 },
  { id: 'river', cost: 2.2, defense: 1.2 },
  { id: 'volcano', cost: 3.5, defense: 1.5 },
  { id: 'ruins', cost: 1.25, defense: 1.15 },
];

export const isLand = t => !TERRAIN[t].water;

const P = list => list;

export const THEMES = {
  vulkara: {
    name: 'Ashen Cradle',
    names: { deep: 'Magma sea', shallow: 'Lava shallows', plains: 'Ash plains', wild: 'Basalt dunes', highland: 'Cinder highlands', mountain: 'Obsidian peaks', river: 'Lava river', volcano: 'Volcano', ruins: 'Cindari ruins' },
    gen: { land: 0.36, continents: 5, islands: 10, mountains: 0.6, rivers: 7, volcanoes: 5, wild: 0.35, ruins: 0.03, lakes: 2 },
    lands: ['pyr', 'ash', 'cin', 'dra', 'kor', 'vul', 'ign', 'ar', 'os', 'eth'],
    pal: {
      deep: P(['#34164e', '#3e1a58']), shallow: P(['#5c1a50', '#8c2440', '#d8482a']), coast: '#ffb02e',
      plains: P(['#5c3a2c', '#6c4634', '#7c523c']), wild: P(['#6e3a24', '#80442a', '#925030']),
      highland: P(['#3a2a26', '#4a3630', '#5a443c']), mountain: P(['#3a2430', '#573638', '#875643', '#c98f66']),
      river: P(['#d8400f', '#ff8a1e']), volcano: P(['#1a0f0d', '#ff5a1a', '#ffd25e']), ruins: P(['#2a1d18', '#6b4d40']),
    },
  },
  cryonis: {
    name: 'Frozen Frontier',
    names: { deep: 'Frozen ocean', shallow: 'Ice shelf', plains: 'Snowfield', wild: 'Crystal fields', highland: 'Glacier', mountain: 'Ice ridge', river: 'Meltwater', volcano: 'Cryo-vent', ruins: 'Glacari spires' },
    gen: { land: 0.35, continents: 5, islands: 12, mountains: 0.5, rivers: 6, volcanoes: 1, wild: 0.22, ruins: 0.02, lakes: 9 },
    lands: ['gla', 'cri', 'ys', 'fro', 'hel', 'nor', 'ri', 'ka', 'sel', 'vik'],
    pal: {
      deep: P(['#123a78', '#174588']), shallow: P(['#123a66', '#1d5486', '#3a78a8']), coast: '#d6efff',
      plains: P(['#a9c3dc', '#bcd3e8', '#cfe1f2']), wild: P(['#8a72d0', '#a487e8', '#c4a8ff']),
      highland: P(['#7d9cbe', '#93b2d2', '#e6f2fb']), mountain: P(['#2a3a5a', '#4a6488', '#7c9cc4', '#ffffff']),
      river: P(['#5fc8ff', '#9fe8ff']), volcano: P(['#1a2440', '#7fd3ff', '#e6f6ff']), ruins: P(['#5a7699', '#d8f2ff']),
    },
  },
  mycelion: {
    name: 'Living World',
    names: { deep: 'Spore sea', shallow: 'Fungal marsh', plains: 'Moss plain', wild: 'Fungal forest', highland: 'Mycelium ridge', mountain: 'Giant fungi', river: 'Spore stream', volcano: 'Bloom crater', ruins: 'Hollow growths' },
    gen: { land: 0.38, continents: 6, islands: 9, mountains: 0.4, rivers: 9, volcanoes: 2, wild: 0.55, ruins: 0.02, lakes: 5 },
    lands: ['my', 'co', 'spo', 'ra', 'thal', 'lu', 'ven', 'ga', 'mo', 'ri'],
    pal: {
      deep: P(['#3a1470', '#441a80']), shallow: P(['#5a2496', '#7a34ac', '#a848c0']), coast: '#c4ff6a',
      plains: P(['#2f6a3a', '#3a7c42', '#478e4a']), wild: P(['#3b1c49', '#4d2759', '#62306e']),
      highland: P(['#5a2a6a', '#6e3a7e', '#86508e']), mountain: P(['#1a0824', '#5a1a6a', '#a03aa8', '#ff6ad2']),
      river: P(['#9adf3a', '#c4ff6a']), volcano: P(['#2a0a35', '#ff6ad2', '#ffd6f4']), ruins: P(['#4d2759', '#c4ff6a']),
    },
  },
  xythera: {
    name: 'World of Ancient Machines',
    names: { deep: 'Void sea', shallow: 'Oil shallows', plains: 'Rust desert', wild: 'Metal plains', highland: 'Bronze mesa', mountain: 'Machine ridge', river: 'Energy channel', volcano: 'Reactor crater', ruins: 'Axiom ruins' },
    gen: { land: 0.36, continents: 4, islands: 10, mountains: 0.5, rivers: 5, volcanoes: 2, wild: 0.35, ruins: 0.08, lakes: 3 },
    lands: ['ax', 'xy', 'tor', 'qua', 'zen', 'ion', 'cor', 'tek', 'um', 'ra'],
    pal: {
      deep: P(['#0f3552', '#124060']), shallow: P(['#135070', '#177088', '#22a0a8']), coast: '#3ad8ff',
      plains: P(['#6a3c1e', '#7a4824', '#8a5428']), wild: P(['#454a68', '#50567a', '#5c638a']),
      highland: P(['#8a5e2c', '#a8783a', '#c08a44']), mountain: P(['#21150c', '#5a3c1a', '#9b6d32', '#e3b45e']),
      river: P(['#2fc6ff', '#a8f4ff']), volcano: P(['#14141c', '#3ad8ff', '#e0fbff']), ruins: P(['#3a2818', '#e3b45e']),
    },
  },
  noctyra: {
    name: 'Eternal Eclipse',
    names: { deep: 'Crimson void', shallow: 'Blood shallows', plains: 'Dusk plains', wild: 'Violet wastes', highland: 'Shadow uplands', mountain: 'Obsidian spires', river: 'Crimson river', volcano: 'Rift', ruins: 'Umbral megastructure' },
    gen: { land: 0.38, continents: 5, islands: 8, mountains: 0.55, rivers: 8, volcanoes: 3, wild: 0.4, ruins: 0.06, lakes: 3 },
    lands: ['noc', 'um', 'bra', 'sha', 'vel', 'mor', 'eth', 'ny', 'xa', 'dus'],
    pal: {
      deep: P(['#3c0c34', '#4a103c']), shallow: P(['#661440', '#881a48', '#b8264e']), coast: '#ff3a4a',
      plains: P(['#3c3458', '#463c66', '#524674']), wild: P(['#33234a', '#3e2a58', '#4b3268']),
      highland: P(['#2a2238', '#362c48', '#443858']), mountain: P(['#050409', '#171223', '#36284d', '#7a5aa8']),
      river: P(['#b0102a', '#ff3a4a']), volcano: P(['#0a0208', '#ff2a3a', '#ffb0b8']), ruins: P(['#171223', '#b98bff']),
    },
  },
};

export const THEME_IDS = Object.keys(THEMES);
