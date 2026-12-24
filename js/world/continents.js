// The five campaign planets as they really are: hand-drawn continents, the
// same every time. Coordinates run 0..100 west to east and 0..55 north to
// south. generate.js roughens the outlines and adds rivers, biomes and
// ruins on top. The first continent is the big one: you and the planet's
// ruler both start on it; the others lie across the sea.
//   lands:  [name, outline]          seas: outlines cut out of the land
//   ranges: mountain chains          isles: [x, y, radius]
//   rough:  how ragged the coasts are
const pts = s => s.split(' ').map(p => p.split(',').map(Number));

export const MAP_SIZE = [1740, 957];

export const CONTINENTS = {
  // A shattered caldera: a horseshoe of land around a burning island.
  vulkara: {
    rough: 1,
    lands: [
      ['Ashkar', pts('13,17 19,10 28,7 37,6 46,8 54,5 63,7 71,12 75,20 73,29 68,35 61,36 58,30 62,23 57,17 49,15 42,18 34,18 30,22 32,29 28,35 20,34 14,27')],
      ['Caldera', pts('41,25 47,22 53,25 54,32 49,36 42,34 38,30')],
      ['Emberon', pts('6,41 15,38 24,41 31,45 28,50 18,51 8,48')],
      ['Cindral', pts('36,43 45,40 55,42 61,46 53,51 42,50')],
      ['Pyrrhos', pts('81,11 88,7 94,13 96,24 92,34 85,37 80,31 83,21')],
      ['Scoria', pts('68,43 77,41 87,43 93,48 83,52 71,50')],
    ],
    seas: [],
    ranges: [pts('17,30 17,17 27,11 41,11 55,10 67,15 70,25 64,33'), pts('43,28 50,30'), pts('88,12 90,24 86,32')],
    isles: [[5, 12, 1.4], [8, 30, 1.2], [36, 38, 1], [79, 5, 1], [64, 40, 0.9], [4, 21, 0.9], [57, 38, 0.8]],
  },
  // Two polar shelves with a broken, frozen middle between them.
  cryonis: {
    rough: 1.35,
    lands: [
      ['Norrgard', pts('10,22 18,16 27,19 35,15 44,18 52,15 62,18 70,16 77,21 74,28 66,29 60,35 52,33 45,37 36,33 29,36 20,33 12,30')],
      ['Hvitra', pts('17,4 32,5 46,4 60,5 74,4 85,6 81,10 68,11 55,9 42,10 30,11 19,9')],
      ['Sorisk', pts('22,45 34,42 46,44 58,42 68,45 74,49 60,51 44,51 28,50')],
      ['Skaldi', pts('84,17 91,15 96,22 95,32 89,37 83,32 85,25')],
      ['Jorund', pts('3,38 11,37 16,42 14,49 7,50 3,45')],
      ['Rime', pts('80,43 88,41 95,45 92,50 83,50')],
    ],
    seas: [pts('38,24 45,23 48,27 42,29')],
    ranges: [pts('16,25 27,26 35,21 44,21 54,22 65,24 72,22'), pts('30,8 50,7 70,8'), pts('90,19 90,32'), pts('32,47 50,48 64,48')],
    isles: [[5, 15, 1.6], [6, 28, 1.2], [80, 38, 1.1], [54, 38.5, 1], [18, 39, 1], [92, 8, 1.4], [8, 6, 1.5], [69, 37, 1.2]],
  },
  // One living organism: a continent that reaches out in tendrils.
  mycelion: {
    rough: 1.2,
    lands: [
      ['Mycora', pts('30,24 20,20 12,13 15,9 24,13 33,16 37,9 43,5 48,8 46,16 54,19 64,15 74,12 77,17 69,22 60,26 66,33 71,40 66,43 59,38 52,32 45,33 41,41 36,46 31,43 34,35 30,31 19,34 13,31 18,27')],
      ['Sporeth', pts('84,6 91,5 96,12 93,20 86,21 82,14')],
      ['Hyphos', pts('81,27 89,25 95,31 94,40 87,44 80,39 78,32')],
      ['Gillmere', pts('5,41 15,39 24,43 26,49 15,52 6,48')],
      ['Lamella', pts('46,46 53,43 60,47 58,52 48,52')],
      ['Volva', pts('55,4 66,3 71,7 63,10 56,9')],
      ['Stipe', pts('2,19 8,18 10,24 8,32 3,30')],
    ],
    seas: [],
    ranges: [pts('17,12 28,18 38,24 50,24 62,20 73,15'), pts('38,26 37,42'), pts('54,27 67,40'), pts('88,29 88,40')],
    isles: [[25, 6, 1.3], [57, 13, 0.9], [74, 47, 1.4], [28, 38, 0.8], [89, 49, 1.2], [6, 9, 1.2], [76, 23.5, 0.9], [37, 51, 0.9]],
  },
  // Machine-cut plates with hard angles and straight channels.
  xythera: {
    rough: 0.35,
    lands: [
      ['Axiom Prime', pts('16,14 33,14 40,20 52,20 58,14 74,14 79,22 74,30 62,30 56,36 44,36 38,30 20,30 12,22')],
      ['Vector', pts('39,4 54,4 58,9 53,14 42,14 37,9')],
      ['Lattice', pts('30,42 42,42 46,47 41,52 29,52 25,47')],
      ['Kernel', pts('55,42 68,42 73,47 68,52 55,52 51,47')],
      ['Ordinal', pts('86,15 93,15 97,23 93,31 86,31 83,23')],
      ['Cipher', pts('80,38 90,38 94,44 90,50 80,50 77,44')],
      ['Null', pts('7,36 17,36 21,42 17,48 7,48 3,42')],
    ],
    seas: [pts('46,25 51,25 53,28 51,31 46,31 44,28')],
    ranges: [pts('20,18 34,18 40,25'), pts('57,25 60,19 74,19'), pts('90,18 90,28'), pts('58,47 68,47')],
    isles: [[8, 8, 1.6], [24, 7, 1.6], [70, 6, 1.8], [88, 7, 1.4], [5, 27, 1.2], [68, 36, 1.2]],
  },
  // The Dominion's throne world: one vast continent around an inland sea.
  noctyra: {
    rough: 1.1,
    lands: [
      ['Imperia', pts('7,20 14,11 24,8 33,13 42,8 53,10 62,6 73,8 81,15 83,24 78,32 69,33 63,39 54,37 47,31 38,34 31,40 23,38 20,31 10,29')],
      ['Umbral', pts('90,7 96,10 98,20 95,29 90,26 87,16')],
      ['Tenebrae', pts('75,40 84,36 94,36 97,43 91,49 80,49')],
      ['Nihil', pts('39,42 50,43 62,45 67,49 56,52 42,51')],
      ['Vesper', pts('4,37 13,38 18,44 28,46 29,51 16,52 5,48')],
      ['Obsidia', pts('3,4 9,3 11,7 7,11 3,10')],
    ],
    seas: [pts('44,16 54,15 60,19 55,24 46,23')],
    ranges: [pts('13,24 16,16 26,13 37,17'), pts('42,27 52,29 64,29 75,26 77,18 66,11'), pts('27,34 36,30'), pts('92,13 93,24'), pts('82,43 92,42')],
    isles: [[37, 38.5, 0.9], [71, 44, 1.2], [85, 32, 0.9], [17, 6, 1], [34, 47, 1], [72, 38, 1], [51, 18.5, 0.9]],
  },
};
