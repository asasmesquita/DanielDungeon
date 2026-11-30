'use strict';

// ============================================================================
// Constants
// ============================================================================

const TILE_SIZE = 16; // pixels per tile on the backing canvas
const MAP_WIDTH = 80;
const MAP_HEIGHT = 50;

const DANIEL_MAX_HP = 20;
const DANIEL_ATTACK_DAMAGE = 4;

const TILE = { WALL: 0, FLOOR: 1, DOOR: 2 };

// ============================================================================
// Sprites
// ============================================================================

// A sprite is { pixels, palette }. pixels is a 2D array of palette indices
// (rows of columns); palette maps index -> CSS color, with null = transparent.
const SPRITE_SIZE = 8; // sprites are 8x8 and are drawn scaled to TILE_SIZE

function makeSprite(rows, palette) {
  return {
    pixels: rows.map(function (row) {
      return row.split('').map(Number);
    }),
    palette: palette
  };
}

const SPRITES = {
  daniel: makeSprite([
    '00111100',
    '01111110',
    '01232310',
    '00222200',
    '04444440',
    '24444442',
    '00400400',
    '05500550'
  ], [null, '#6b3f1d', '#f2c9a0', '#1a1a1a', '#2f6fd6', '#3b2a1a']),

  goblin: makeSprite([
    '10000001',
    '11100111',
    '01111110',
    '01211210',
    '01111110',
    '00133100',
    '01111110',
    '01100110'
  ], [null, '#4caf3a', '#d8201c', '#ffffff']),

  skeleton: makeSprite([
    '00111100',
    '01111110',
    '01211210',
    '01111110',
    '00122100',
    '01111110',
    '00111100',
    '01100110'
  ], [null, '#e8e8dc', '#1a1a1a']),

  ogre: makeSprite([
    '00111100',
    '01111110',
    '11211211',
    '11111111',
    '11322311',
    '11111111',
    '01111110',
    '11100111'
  ], [null, '#a0633a', '#1a1a1a', '#f4f0e0']),

  key: makeSprite([
    '00000000',
    '00111000',
    '01001000',
    '01001000',
    '00111000',
    '00010000',
    '00011000',
    '00010000'
  ], [null, '#ffd23f']),

  doorClosed: makeSprite([
    '11111111',
    '12222221',
    '12222221',
    '12222321',
    '12222321',
    '12222221',
    '12222221',
    '11111111'
  ], [null, '#4a2c12', '#8a5a2b', '#ffd23f']),

  doorOpen: makeSprite([
    '11111111',
    '13333331',
    '13333331',
    '13333331',
    '13333331',
    '13333331',
    '13333331',
    '11111111'
  ], [null, '#4a2c12', null, '#14100c']),

  queen: makeSprite([
    '01010100',
    '01111100',
    '00222200',
    '02322320',
    '00222200',
    '04444440',
    '44444444',
    '44444444'
  ], [null, '#ffd23f', '#f2c9a0', '#1a1a1a', '#9b2fc7']),

  princess: makeSprite([
    '00010000',
    '00111000',
    '01222210',
    '00232300',
    '00222200',
    '00444400',
    '04444440',
    '44444444'
  ], [null, '#ffd23f', '#f2c9a0', '#1a1a1a', '#ff7eb6']),

  wallTile: makeSprite([
    '11111211',
    '11111211',
    '22222222',
    '11211111',
    '11211111',
    '22222222',
    '11111211',
    '11111211'
  ], [null, '#5b5b6e', '#34343f']),

  floorTile: makeSprite([
    '11111111',
    '11111211',
    '11111111',
    '11211111',
    '11111111',
    '11111121',
    '11111111',
    '12111111'
  ], [null, '#2a2a38', '#32323f'])
};

// Defined after SPRITES because it references the sprite data.
const MONSTER_TYPES = {
  goblin: { hp: 8, damage: 2, sprite: SPRITES.goblin },
  skeleton: { hp: 12, damage: 3, sprite: SPRITES.skeleton },
  ogre: { hp: 18, damage: 4, sprite: SPRITES.ogre }
};

// ============================================================================
// MapData
// ============================================================================

// Hand-authored 40x25 layout. '#' = wall, '.' = floor, 'D' = cell door.
// Rooms: R1 start (1-8,1-6), R2 (14-24,1-7), R3 (30-38,1-6), R4 (1-9,10-16),
// R5 (16-26,11-17), R6 key room (1-12,19-23). Cell is (32-37,18-22), reached
// via the corridor along y=14 / x=34 to the door at (34,17).
const MAP_ROWS = [
  '########################################',
  '#........#####...........#####.........#',
  '#........#####...........#####.........#',
  '#......................................#',
  '#........#####...........#####.........#',
  '#........#####...........#####.........#',
  '#........#####...........#####.........#',
  '####.#########...........###############',
  '####.###############.###################',
  '####.###############.###################',
  '#.........##########.###################',
  '#.........######...........#############',
  '#.........######...........#############',
  '#..........................#############',
  '#.........######...................#####',
  '#.........######...........#######.#####',
  '#.........######...........#######.#####',
  '####.###########...........#######D#####',
  '####.###########################......##',
  '#............###################......##',
  '#............###################......##',
  '#............###################......##',
  '#............###################......##',
  '#............###########################',
  '########################################'
];

// The hand-authored layout above is the top-left corner of the full 80x50
// dungeon. The rest is carved from solid wall: extra rooms plus corridors.
const mapGrid = [];
for (let gy = 0; gy < MAP_HEIGHT; gy++) {
  const gridRow = [];
  for (let gx = 0; gx < MAP_WIDTH; gx++) {
    const ch = gy < MAP_ROWS.length && gx < MAP_ROWS[gy].length ? MAP_ROWS[gy][gx] : '#';
    gridRow.push(ch === '.' ? TILE.FLOOR : ch === 'D' ? TILE.DOOR : TILE.WALL);
  }
  mapGrid.push(gridRow);
}

function carveRect(x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) mapGrid[y][x] = TILE.FLOOR;
  }
}

const EXTRA_ROOMS = [
  // East / north-east
  { x0: 44, y0: 1, x1: 54, y1: 8 },
  { x0: 60, y0: 2, x1: 70, y1: 9 },
  { x0: 72, y0: 1, x1: 78, y1: 7 },
  { x0: 44, y0: 14, x1: 56, y1: 22 },
  { x0: 62, y0: 14, x1: 76, y1: 24 },
  // South
  { x0: 1, y0: 28, x1: 12, y1: 36 },
  { x0: 18, y0: 28, x1: 30, y1: 38 },
  { x0: 36, y0: 30, x1: 48, y1: 40 },
  { x0: 54, y0: 30, x1: 68, y1: 40 },
  { x0: 70, y0: 30, x1: 78, y1: 38 },
  // Bottom row
  { x0: 5, y0: 42, x1: 20, y1: 48 },
  { x0: 26, y0: 43, x1: 40, y1: 48 },
  { x0: 50, y0: 43, x1: 64, y1: 48 },
  { x0: 68, y0: 42, x1: 78, y1: 48 }
];
EXTRA_ROOMS.forEach(function (r) { carveRect(r.x0, r.y0, r.x1, r.y1); });

// Corridors (inclusive line segments).
[
  [39, 3, 72, 3],   // east out of R3 through the north-east rooms
  [50, 8, 50, 14],  // north-east room down to the east room
  [56, 18, 62, 18],
  [65, 9, 65, 14],
  [6, 24, 6, 28],   // key room down to the south-west room
  [12, 32, 18, 32],
  [30, 34, 36, 34],
  [48, 35, 54, 35],
  [68, 35, 70, 35],
  [72, 24, 72, 30],
  [46, 22, 46, 30],
  [8, 36, 8, 42],
  [20, 45, 26, 45],
  [22, 38, 22, 43],
  [40, 40, 40, 43],
  [40, 46, 50, 46],
  [60, 40, 60, 43],
  [64, 45, 68, 45],
  [74, 38, 74, 42]
].forEach(function (c) { carveRect(c[0], c[1], c[2], c[3]); });

const mapDefinition = {
  grid: mapGrid,
  start: { x: 2, y: 2 },
  // Rooms R1..R6 (inclusive bounds). R1, R4 and R6 hold no monsters.
  rooms: [
    { x0: 1, y0: 1, x1: 8, y1: 6 },
    { x0: 14, y0: 1, x1: 24, y1: 7 },
    { x0: 30, y0: 1, x1: 38, y1: 6 },
    { x0: 1, y0: 10, x1: 9, y1: 16 },
    { x0: 16, y0: 11, x1: 26, y1: 17 },
    { x0: 1, y0: 19, x1: 12, y1: 23 }
  ],
  monsterSpawns: [
    { x: 19, y: 4, type: 'goblin' },    // R2
    { x: 34, y: 3, type: 'ogre' },      // R3
    { x: 21, y: 14, type: 'skeleton' }, // R5
    { x: 12, y: 13, type: 'goblin' },   // corridor R4-R5
    { x: 6, y: 13, type: 'goblin' },    // R4
    { x: 5, y: 21, type: 'skeleton' },  // R6
    { x: 22, y: 6, type: 'skeleton' },  // R2
    { x: 36, y: 5, type: 'goblin' },    // R3
    { x: 28, y: 3, type: 'goblin' },    // corridor
    // North-east
    { x: 41, y: 3, type: 'goblin' },
    { x: 48, y: 4, type: 'goblin' },
    { x: 52, y: 6, type: 'skeleton' },
    { x: 46, y: 2, type: 'goblin' },
    { x: 63, y: 5, type: 'ogre' },
    { x: 68, y: 7, type: 'skeleton' },
    { x: 66, y: 3, type: 'goblin' },
    { x: 75, y: 4, type: 'ogre' },
    { x: 77, y: 6, type: 'goblin' },
    // East
    { x: 48, y: 16, type: 'skeleton' },
    { x: 54, y: 20, type: 'ogre' },
    { x: 50, y: 18, type: 'goblin' },
    { x: 65, y: 17, type: 'goblin' },
    { x: 70, y: 20, type: 'skeleton' },
    { x: 74, y: 22, type: 'ogre' },
    { x: 63, y: 22, type: 'goblin' },
    // South
    { x: 4, y: 31, type: 'goblin' },
    { x: 10, y: 34, type: 'skeleton' },
    { x: 22, y: 30, type: 'goblin' },
    { x: 27, y: 36, type: 'ogre' },
    { x: 24, y: 33, type: 'skeleton' },
    { x: 40, y: 33, type: 'skeleton' },
    { x: 44, y: 38, type: 'goblin' },
    { x: 38, y: 36, type: 'ogre' },
    { x: 58, y: 33, type: 'goblin' },
    { x: 64, y: 37, type: 'skeleton' },
    { x: 66, y: 32, type: 'ogre' },
    { x: 74, y: 33, type: 'goblin' },
    { x: 76, y: 36, type: 'ogre' },
    // Bottom
    { x: 10, y: 45, type: 'skeleton' },
    { x: 16, y: 47, type: 'goblin' },
    { x: 30, y: 45, type: 'ogre' },
    { x: 36, y: 47, type: 'skeleton' },
    { x: 55, y: 45, type: 'goblin' },
    { x: 60, y: 47, type: 'skeleton' },
    { x: 72, y: 44, type: 'ogre' },
    { x: 76, y: 47, type: 'goblin' }
  ],
  // Key sits in R6, reachable via R1 -> x=4 corridor -> R4 -> x=4 corridor -> R6.
  keySpawn: { x: 10, y: 21 },
  doorTile: { x: 34, y: 17 },
  cell: { x0: 32, y0: 18, x1: 37, y1: 22 },
  queenSpawn: { x: 34, y: 20 },
  princessSpawns: [{ x: 33, y: 21 }, { x: 35, y: 21 }]
};

// ============================================================================
// GameState
// ============================================================================

function isInBounds(x, y) {
  return Number.isInteger(x) && Number.isInteger(y) &&
    x >= 0 && x < MAP_WIDTH && y >= 0 && y < MAP_HEIGHT;
}

function tileKey(x, y) {
  return x + ',' + y;
}

// Builds a brand-new, plain state object. Sets and the monster array are
// created fresh on every call so no mutable state is shared between games.
function createInitialState() {
  return {
    phase: 'entry', // 'entry' | 'playing' | 'win' | 'lose'
    daniel: {
      x: mapDefinition.start.x,
      y: mapDefinition.start.y,
      hp: DANIEL_MAX_HP,
      hasKey: false
    },
    monsters: mapDefinition.monsterSpawns.map(function (spawn, i) {
      return {
        id: 'm' + i,
        x: spawn.x,
        y: spawn.y,
        type: spawn.type,
        hp: MONSTER_TYPES[spawn.type].hp,
        alive: true
      };
    }),
    keyOnMap: true,  // false once Daniel has picked the key up
    doorOpen: false,
    explored: new Set(), // "x,y" keys, only ever grows
    visible: new Set(),  // recomputed every turn
    turn: 0,
    quiz: null,   // active spell question popup
    effect: null, // active fireball / fizzle animation
    message: '',
    muted: false
  };
}

// ============================================================================
// Input
// ============================================================================

// Maps event.key to a movement direction. Letters are matched lowercase.
const MOVE_KEYS = {
  ArrowUp: [0, -1], w: [0, -1],
  ArrowDown: [0, 1], s: [0, 1],
  ArrowLeft: [-1, 0], a: [-1, 0],
  ArrowRight: [1, 0], d: [1, 0]
};

// Returns { type: 'move', dx, dy } | { type: 'confirm' } | { type: 'mute' } | null.
function keyToAction(key) {
  if (key === 'Enter') return { type: 'confirm' };
  if (typeof key !== 'string') return null;
  const k = key.length === 1 ? key.toLowerCase() : key;
  if (k === 'm') return { type: 'mute' };
  if (k === 'f' || k === ' ') return { type: 'cast' };
  if (k >= '1' && k <= '5' && k.length === 1) return { type: 'answer', index: Number(k) - 1 };
  if (Object.prototype.hasOwnProperty.call(MOVE_KEYS, k)) {
    return { type: 'move', dx: MOVE_KEYS[k][0], dy: MOVE_KEYS[k][1] };
  }
  return null;
}

// ============================================================================
// Rules
// ============================================================================

// Returns hp reduced by amount, never below 0.
function applyDamage(hp, amount) {
  return Math.max(0, hp - amount);
}

// Portuguese display names (all masculine).
const MONSTER_NAMES_PT = { goblin: 'goblin', skeleton: 'esqueleto', ogre: 'ogro' };

function monsterName(monster) {
  const name = MONSTER_NAMES_PT[monster.type] || monster.type;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// Appends a combat line to state.message (several attacks can happen per turn).
function addMessage(state, text) {
  state.message = state.message ? state.message + ' ' + text : text;
}

function getMonsterAt(state, x, y) {
  for (let i = 0; i < state.monsters.length; i++) {
    const m = state.monsters[i];
    if (m.alive && m.x === x && m.y === y) return m;
  }
  return null;
}

// True if a character can stand on (x, y) as far as terrain is concerned.
// Floor is open; the cell door is only passable once open. Key/door
// interaction (picking up, unlocking, messages) belongs to the key/door rules.
function isWalkable(state, x, y) {
  if (!isInBounds(x, y)) return false;
  const t = mapDefinition.grid[y][x];
  if (t === TILE.FLOOR) return true;
  if (t === TILE.DOOR) return state.doorOpen;
  return false;
}

function chebyshevDistance(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

// Daniel hits a monster for DANIEL_ATTACK_DAMAGE. A monster at 0 HP is
// removed from the map. Does not advance the turn.
function resolveDanielAttack(state, monster) {
  monster.hp = applyDamage(monster.hp, DANIEL_ATTACK_DAMAGE);
  const pt = MONSTER_NAMES_PT[monster.type] || monster.type;
  addMessage(state, 'Daniel acerta o ' + pt + ' causando ' + DANIEL_ATTACK_DAMAGE + ' de dano.');
  if (monster.hp === 0) {
    monster.alive = false;
    state.monsters = state.monsters.filter(function (m) {
      return m !== monster;
    });
    addMessage(state, 'O ' + pt + ' foi derrotado.');
  }
  return state;
}

// Every surviving monster adjacent (8-neighbourhood) to Daniel hits him.
function resolveMonsterRetaliation(state) {
  const d = state.daniel;
  state.monsters.forEach(function (m) {
    if (!m.alive) return;
    if (chebyshevDistance(m.x, m.y, d.x, d.y) !== 1) return;
    const damage = MONSTER_TYPES[m.type].damage;
    d.hp = applyDamage(d.hp, damage);
    addMessage(state, monsterName(m) + ' acerta Daniel causando ' + damage + ' de dano.');
  });
  return state;
}

// Each monster in line of sight and not adjacent steps one tile closer to
// Daniel (Chebyshev distance shrinks by one). Expects state.visible to be
// current. Monsters never enter walls, closed doors, Daniel or each other.
function advanceMonsters(state) {
  const d = state.daniel;
  state.monsters.forEach(function (m) {
    if (!m.alive) return;
    if (!state.visible.has(tileKey(m.x, m.y))) return;
    const dist = chebyshevDistance(m.x, m.y, d.x, d.y);
    if (dist <= 1) return;
    const sx = Math.sign(d.x - m.x);
    const sy = Math.sign(d.y - m.y);
    // Prefer the diagonal step, then the straight steps.
    const steps = [[sx, sy], [sx, 0], [0, sy]];
    for (let i = 0; i < steps.length; i++) {
      const nx = m.x + steps[i][0];
      const ny = m.y + steps[i][1];
      if (nx === m.x && ny === m.y) continue;
      if (chebyshevDistance(nx, ny, d.x, d.y) >= dist) continue;
      if (!isWalkable(state, nx, ny)) continue;
      if (nx === d.x && ny === d.y) continue;
      if (getMonsterAt(state, nx, ny)) continue;
      m.x = nx;
      m.y = ny;
      break;
    }
  });
  return state;
}

// Picks up the key if Daniel stands on its tile and it is still on the map.
function tryPickUpKey(state) {
  const k = mapDefinition.keySpawn;
  if (state.keyOnMap && state.daniel.x === k.x && state.daniel.y === k.y) {
    state.keyOnMap = false;
    state.daniel.hasKey = true;
    addMessage(state, 'Daniel pega a chave.');
  }
  return state;
}

// Daniel tries to step onto the closed cell door. With the key the door
// opens, the key is consumed and Daniel moves onto the door tile. Without
// it nothing changes except the message. Does not advance the turn itself.
function tryOpenDoor(state) {
  if (!state.daniel.hasKey) {
    state.message = 'A porta está trancada.';
    return { state: state, locked: true };
  }
  state.daniel.hasKey = false;
  state.doorOpen = true;
  state.daniel.x = mapDefinition.doorTile.x;
  state.daniel.y = mapDefinition.doorTile.y;
  addMessage(state, 'Daniel destranca a porta.');
  return { state: state, locked: false };
}

// Win: door is open and Daniel is adjacent to the queen.
function checkWin(state) {
  const q = mapDefinition.queenSpawn;
  return state.doorOpen &&
    chebyshevDistance(state.daniel.x, state.daniel.y, q.x, q.y) === 1;
}

// Lose: Daniel has no hit points left.
function checkLose(state) {
  return state.daniel.hp <= 0;
}

// ============================================================================
// Spell quiz
// ============================================================================

const QUIZ_TIME_MS = 10000;
const FIREBALL_MS = 600;
const FIZZLE_MS = 900;

// Each question has 5 options; `answer` is the index of the right one.
const QUESTIONS = [
  { q: 'Quanto é 7 x 8?', options: ['54', '56', '58', '64', '48'], answer: 1 },
  { q: 'Qual é a capital do Brasil?', options: ['Rio de Janeiro', 'São Paulo', 'Brasília', 'Salvador', 'Lisboa'], answer: 2 },
  { q: 'Quantos lados tem um hexágono?', options: ['4', '5', '7', '6', '8'], answer: 3 },
  { q: 'Qual planeta é conhecido como Planeta Vermelho?', options: ['Vênus', 'Júpiter', 'Saturno', 'Mercúrio', 'Marte'], answer: 4 },
  { q: 'Quanto é 15 + 27?', options: ['42', '41', '43', '52', '32'], answer: 0 },
  { q: 'Qual animal é o maior do mundo?', options: ['Elefante', 'Baleia-azul', 'Girafa', 'Tubarão-branco', 'Hipopótamo'], answer: 1 },
  { q: 'Quantos dias tem uma semana?', options: ['5', '6', '7', '8', '10'], answer: 2 },
  { q: 'Qual é o resultado de 100 / 4?', options: ['20', '30', '24', '25', '40'], answer: 3 },
  { q: 'Qual destes é um mamífero?', options: ['Pinguim', 'Cobra', 'Sapo', 'Tubarão', 'Morcego'], answer: 4 },
  { q: 'Qual a cor resultante de azul + amarelo?', options: ['Verde', 'Roxo', 'Laranja', 'Marrom', 'Rosa'], answer: 0 },
  { q: 'Em qual oceano fica o Brasil (costa leste)?', options: ['Pacífico', 'Atlântico', 'Índico', 'Ártico', 'Glacial'], answer: 1 },
  { q: 'Quanto é 9 x 9?', options: ['72', '79', '81', '90', '99'], answer: 2 },
  { q: 'Quanto é 12 x 12?', options: ['124', '132', '144', '154', '164'], answer: 2 },
  { q: 'Quanto é 63 / 7?', options: ['7', '8', '10', '9', '6'], answer: 3 },
  { q: 'Quanto é 100 - 37?', options: ['73', '67', '57', '53', '63'], answer: 4 },
  { q: 'Quanto é 6 x 7?', options: ['42', '36', '48', '49', '40'], answer: 0 },
  { q: 'Qual é a metade de 90?', options: ['35', '45', '40', '55', '50'], answer: 1 },
  { q: 'Quantos meses tem um ano?', options: ['10', '11', '12', '13', '14'], answer: 2 },
  { q: 'Quantos minutos tem uma hora?', options: ['30', '100', '90', '60', '50'], answer: 3 },
  { q: 'Qual é o maior planeta do Sistema Solar?', options: ['Terra', 'Marte', 'Saturno', 'Netuno', 'Júpiter'], answer: 4 },
  { q: 'Qual é a estrela do nosso Sistema Solar?', options: ['Sol', 'Lua', 'Sírius', 'Vênus', 'Polaris'], answer: 0 },
  { q: 'Qual é o maior país da América do Sul?', options: ['Argentina', 'Brasil', 'Peru', 'Chile', 'Colômbia'], answer: 1 },
  { q: 'Qual é o rio mais extenso do Brasil?', options: ['São Francisco', 'Paraná', 'Amazonas', 'Tietê', 'Madeira'], answer: 2 },
  { q: 'Qual é a capital da França?', options: ['Roma', 'Madri', 'Londres', 'Paris', 'Berlim'], answer: 3 },
  { q: 'Qual é a capital de Portugal?', options: ['Porto', 'Coimbra', 'Faro', 'Braga', 'Lisboa'], answer: 4 },
  { q: 'Quantos continentes existem?', options: ['7', '5', '6', '8', '9'], answer: 0 },
  { q: 'Qual gás as plantas absorvem para a fotossíntese?', options: ['Oxigênio', 'Gás carbônico', 'Hidrogênio', 'Nitrogênio', 'Hélio'], answer: 1 },
  { q: 'Qual é o estado da água no gelo?', options: ['Gasoso', 'Líquido', 'Sólido', 'Plasma', 'Vapor'], answer: 2 },
  { q: 'A que temperatura a água ferve (°C)?', options: ['50', '90', '80', '100', '120'], answer: 3 },
  { q: 'Quantas patas tem uma aranha?', options: ['4', '6', '10', '12', '8'], answer: 4 },
  { q: 'Qual animal põe ovos?', options: ['Galinha', 'Cachorro', 'Gato', 'Vaca', 'Cavalo'], answer: 0 },
  { q: 'Qual órgão bombeia o sangue?', options: ['Pulmão', 'Coração', 'Fígado', 'Rim', 'Estômago'], answer: 1 },
  { q: 'Quantos sentidos tem o ser humano (clássicos)?', options: ['3', '4', '5', '6', '7'], answer: 2 },
  { q: 'Qual cor resulta de vermelho + branco?', options: ['Laranja', 'Roxo', 'Marrom', 'Rosa', 'Cinza'], answer: 3 },
  { q: 'Quantas cores tem o arco-íris?', options: ['5', '6', '8', '9', '7'], answer: 4 },
  { q: 'Qual figura tem 3 lados?', options: ['Triângulo', 'Quadrado', 'Círculo', 'Pentágono', 'Losango'], answer: 0 },
  { q: 'Quantos lados tem um octógono?', options: ['6', '8', '7', '9', '10'], answer: 1 },
  { q: 'Qual é o número primo?', options: ['9', '15', '13', '21', '27'], answer: 2 },
  { q: 'Quem pintou a Mona Lisa?', options: ['Picasso', 'Van Gogh', 'Michelangelo', 'Leonardo da Vinci', 'Monet'], answer: 3 },
  { q: 'Qual é o idioma falado no Brasil?', options: ['Espanhol', 'Inglês', 'Francês', 'Italiano', 'Português'], answer: 4 },
  { q: 'Qual instrumento tem teclas brancas e pretas?', options: ['Piano', 'Violão', 'Flauta', 'Tambor', 'Violino'], answer: 0 },
  { q: 'Quantos jogadores tem um time de futebol em campo?', options: ['9', '11', '10', '12', '13'], answer: 1 },
  { q: 'Quantos segundos tem um minuto?', options: ['30', '100', '60', '90', '120'], answer: 2 }
];

let lastQuestionIndex = -1;

// Picks a random question (not the previous one) with shuffled options.
function pickQuestion() {
  let i;
  do {
    i = Math.floor(Math.random() * QUESTIONS.length);
  } while (i === lastQuestionIndex && QUESTIONS.length > 1);
  lastQuestionIndex = i;
  const src = QUESTIONS[i];
  const opts = src.options.map(function (text, idx) {
    return { text: text, correct: idx === src.answer };
  });
  for (let k = opts.length - 1; k > 0; k--) {
    const j = Math.floor(Math.random() * (k + 1));
    const tmp = opts[k]; opts[k] = opts[j]; opts[j] = tmp;
  }
  return {
    text: src.q,
    options: opts.map(function (o) { return o.text; }),
    correctIndex: opts.findIndex(function (o) { return o.correct; })
  };
}

// Nearest living monster currently in Daniel's line of sight, or null.
function findSpellTarget(state) {
  let best = null;
  let bestDist = Infinity;
  state.monsters.forEach(function (m) {
    if (!m.alive || !state.visible.has(tileKey(m.x, m.y))) return;
    const d = chebyshevDistance(m.x, m.y, state.daniel.x, state.daniel.y);
    if (d < bestDist) { best = m; bestDist = d; }
  });
  return best;
}

// Opens the quiz popup if a monster is in sight. Returns true when opened.
function startSpell(state, nowMs) {
  if (state.phase !== 'playing' || state.quiz || state.effect) return false;
  const target = findSpellTarget(state);
  if (!target) {
    state.message = 'Nenhum monstro à vista para lançar o feitiço.';
    return false;
  }
  state.message = '';
  state.quiz = { question: pickQuestion(), target: target, startMs: nowMs };
  return true;
}

// Resolves the quiz: answerIndex is 0-4, or -1 for timeout. Starts the effect.
function answerSpell(state, answerIndex, nowMs) {
  const quiz = state.quiz;
  if (!quiz) return;
  state.quiz = null;
  const correct = answerIndex === quiz.question.correctIndex;
  state.effect = {
    type: correct ? 'fireball' : 'fizzle',
    target: quiz.target,
    from: { x: state.daniel.x, y: state.daniel.y },
    to: { x: quiz.target.x, y: quiz.target.y },
    startMs: nowMs,
    duration: correct ? FIREBALL_MS : FIZZLE_MS,
    timedOut: answerIndex === -1
  };
  playSound(correct ? 'fireball' : 'fizzle');
}

// Advances the quiz timer and spell animation. Call every frame.
function updateSpell(state, nowMs) {
  if (state.quiz && nowMs - state.quiz.startMs >= QUIZ_TIME_MS) {
    answerSpell(state, -1, nowMs);
  }
  const fx = state.effect;
  if (!fx || nowMs - fx.startMs < fx.duration) return;
  state.effect = null;
  state.message = '';
  if (fx.type === 'fireball') {
    const m = fx.target;
    m.alive = false;
    state.monsters = state.monsters.filter(function (o) { return o !== m; });
    addMessage(state, 'O EPSO bolt derrota o ' + (MONSTER_NAMES_PT[m.type] || m.type) + '!');
    playSound('monsterDefeated');
  } else {
    addMessage(state, fx.timedOut ? 'Tempo esgotado! O feitiço falhou.' : 'Resposta errada! O feitiço falhou.');
  }
  // Casting costs a turn: remaining monsters act.
  state.turn += 1;
  updateVisibility(state);
  advanceMonsters(state);
  const hpBefore = state.daniel.hp;
  resolveMonsterRetaliation(state);
  if (state.daniel.hp < hpBefore) playSound('hit');
  if (checkLose(state)) {
    state.phase = 'lose';
    playSound('defeat');
  }
}

// Returns a brand-new state equal to createInitialState().
function restart() {
  return createInitialState();
}

// Handles one movement key press. Walls block without consuming a turn.
// Bumping a monster attacks instead of moving. Stepping onto the closed
// door goes through tryOpenDoor (locked = no turn). Any consumed turn
// recomputes line of sight, advances monsters, lets adjacent survivors
// retaliate, then checks lose and win.
function attemptMove(state, dx, dy) {
  const result = { state: state, moved: false, attacked: false, locked: false };
  const nx = state.daniel.x + dx;
  const ny = state.daniel.y + dy;
  const door = mapDefinition.doorTile;
  const doorWasOpen = state.doorOpen;
  const monstersBefore = state.monsters.length;

  const target = getMonsterAt(state, nx, ny);
  if (target) {
    state.message = '';
    resolveDanielAttack(state, target);
    result.attacked = true;
  } else if (!state.doorOpen && nx === door.x && ny === door.y) {
    state.message = '';
    const opened = tryOpenDoor(state);
    if (opened.locked) {
      result.locked = true;
      return result; // no turn consumed
    }
    result.moved = true;
  } else if (isWalkable(state, nx, ny)) {
    state.message = '';
    state.daniel.x = nx;
    state.daniel.y = ny;
    result.moved = true;
  } else {
    return result; // wall bump: nothing changes, no turn consumed
  }

  const hadKey = state.daniel.hasKey;
  state.turn += 1;
  tryPickUpKey(state);
  updateVisibility(state);
  advanceMonsters(state);
  const hpBeforeRetaliation = state.daniel.hp;
  resolveMonsterRetaliation(state);
  if (checkLose(state)) {
    state.phase = 'lose';
  } else if (checkWin(state)) {
    state.phase = 'win';
  }

  // Sound effects for this turn's events.
  if (result.attacked) playSound('attack');
  else if (!doorWasOpen && state.doorOpen) playSound('doorOpen');
  else if (result.moved) playSound('move');
  if (state.monsters.length < monstersBefore) playSound('monsterDefeated');
  if (!hadKey && state.daniel.hasKey) playSound('keyPickup');
  if (state.daniel.hp < hpBeforeRetaliation) playSound('hit');
  if (state.phase === 'lose') playSound('defeat');
  else if (state.phase === 'win') playSound('victory');
  return result;
}

// ============================================================================
// LineOfSight
// ============================================================================

const VISION_RADIUS = 8; // tiles

// True if the tile at (x, y) stops a ray (out of bounds, wall, or closed door).
function blocksSight(state, x, y) {
  if (!isInBounds(x, y)) return true;
  const t = mapDefinition.grid[y][x];
  if (t === TILE.WALL) return true;
  if (t === TILE.DOOR) {
    const d = mapDefinition.doorTile;
    return !(d.x === x && d.y === y && state.doorOpen);
  }
  return false;
}

// Casts a Bresenham ray from (x0, y0) to (x1, y1), adding each tile it
// reaches to `out`. A blocking tile is itself added (so walls are seen) but
// the ray stops there.
function castRay(state, x0, y0, x1, y1, out) {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (;;) {
    if (!isInBounds(x, y)) return;
    out.add(tileKey(x, y));
    // The origin never blocks; any other blocking tile ends the ray.
    if ((x !== x0 || y !== y0) && blocksSight(state, x, y)) return;
    if (x === x1 && y === y1) return;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}

// Returns a new Set of "x,y" keys visible from Daniel's tile. Does not mutate state.
function computeVisibleTiles(state) {
  const visible = new Set();
  const ox = state.daniel.x;
  const oy = state.daniel.y;
  if (!isInBounds(ox, oy)) return visible;
  const r2 = VISION_RADIUS * VISION_RADIUS;
  for (let ty = oy - VISION_RADIUS; ty <= oy + VISION_RADIUS; ty++) {
    for (let tx = ox - VISION_RADIUS; tx <= ox + VISION_RADIUS; tx++) {
      if (!isInBounds(tx, ty)) continue;
      const ddx = tx - ox;
      const ddy = ty - oy;
      if (ddx * ddx + ddy * ddy > r2) continue;
      castRay(state, ox, oy, tx, ty, visible);
    }
  }
  return visible;
}

// Replaces state.visible and unions it into state.explored (which only grows).
// Call at the start of gameplay and after every turn.
function updateVisibility(state) {
  state.visible = computeVisibleTiles(state);
  state.visible.forEach(function (key) {
    state.explored.add(key);
  });
}

// 'visible' | 'explored' | 'unexplored'
function classifyTile(state, x, y) {
  const key = tileKey(x, y);
  if (state.visible.has(key)) return 'visible';
  if (state.explored.has(key)) return 'explored';
  return 'unexplored';
}

// ============================================================================
// Camera
// ============================================================================

// Picks the viewport's top-left corner (in map pixels) along one axis.
function computeAxisOffset(tilePx, mapPx, canvasPx) {
  // Canvas covers the whole axis: center the map (offset <= 0).
  if (canvasPx >= mapPx) return (mapPx - canvasPx) / 2;
  const center = tilePx + TILE_SIZE / 2;
  const offset = center - canvasPx / 2;
  return Math.min(Math.max(offset, 0), mapPx - canvasPx);
}

// Returns { offsetX, offsetY }: the map-pixel position of the viewport's
// top-left corner. Daniel is centered when possible, and the viewport is
// clamped to the map so it never extends past the edges. Because the clamp
// only moves the viewport toward the map edge Daniel is near, his tile always
// stays fully inside the viewport. If the canvas is larger than the map on an
// axis, the map is centered on that axis instead.
function computeViewport(danielPos, mapWidthPx, mapHeightPx, canvasWidthPx, canvasHeightPx) {
  return {
    offsetX: computeAxisOffset(danielPos.x * TILE_SIZE, mapWidthPx, canvasWidthPx),
    offsetY: computeAxisOffset(danielPos.y * TILE_SIZE, mapHeightPx, canvasHeightPx)
  };
}

// Returns the largest { width, height } that fits inside the window while
// keeping width / height equal to nativeAspectRatio.
function computeCanvasDisplaySize(windowWidth, windowHeight, nativeAspectRatio) {
  const w = Math.max(0, windowWidth);
  const h = Math.max(0, windowHeight);
  if (w / nativeAspectRatio <= h) {
    return { width: w, height: w / nativeAspectRatio };
  }
  return { width: h * nativeAspectRatio, height: h };
}

// ============================================================================
// Renderer
// ============================================================================

const HUD_FONT = 'bold 12px monospace';
const DIM_OVERLAY = 'rgba(0, 0, 0, 0.6)';
const ENTRY_SCENE_MS = 3000; // each story scene lasts this long
const ENTRY_SCENE_COUNT = 5; // the animation loops after all scenes

// Text shown by the HUD (pure helpers so they are easy to check).
function formatHp(hp) {
  return hp + '/' + DANIEL_MAX_HP;
}

function formatMuteIndicator(isMuted) {
  return isMuted ? 'Som: DESLIGADO' : 'Som: LIGADO';
}

// Draws one sprite with its top-left at (px, py), scaled to `size` pixels.
// Null palette entries are transparent.
function drawSprite(ctx, sprite, px, py, size) {
  const scale = size / SPRITE_SIZE;
  for (let r = 0; r < sprite.pixels.length; r++) {
    const row = sprite.pixels[r];
    for (let c = 0; c < row.length; c++) {
      const color = sprite.palette[row[c]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(
        Math.round(px + c * scale),
        Math.round(py + r * scale),
        Math.ceil(scale),
        Math.ceil(scale)
      );
    }
  }
}

function drawCenteredText(ctx, text, cx, y, font, color) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, y);
}

// Creates a renderer bound to a canvas. Returns null (after showing a plain
// message, no exception) when the 2D context is not available, so the caller
// can halt gracefully.
function createRenderer(canvas) {
  const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx) {
    if (typeof document !== 'undefined' && document.body) {
      const note = document.createElement('p');
      note.textContent = 'Desculpe, este navegador não consegue executar Daniel Dungeon (canvas 2D indisponível).';
      note.style.color = '#fff';
      note.style.fontFamily = 'monospace';
      document.body.appendChild(note);
    }
    return null;
  }
  ctx.imageSmoothingEnabled = false;

  function tileSprite(x, y) {
    const t = mapDefinition.grid[y][x];
    if (t === TILE.WALL) return SPRITES.wallTile;
    // Door tile: closed or open sprite (open one is dark with a frame).
    if (t === TILE.DOOR) return null;
    return SPRITES.floorTile;
  }

  function drawWorld(state) {
    const w = canvas.width;
    const h = canvas.height;
    const view = computeViewport(
      state.daniel, MAP_WIDTH * TILE_SIZE, MAP_HEIGHT * TILE_SIZE, w, h
    );
    const ox = Math.round(view.offsetX);
    const oy = Math.round(view.offsetY);

    // Background.
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);

    const x0 = Math.max(0, Math.floor(ox / TILE_SIZE));
    const y0 = Math.max(0, Math.floor(oy / TILE_SIZE));
    const x1 = Math.min(MAP_WIDTH - 1, Math.floor((ox + w - 1) / TILE_SIZE));
    const y1 = Math.min(MAP_HEIGHT - 1, Math.floor((oy + h - 1) / TILE_SIZE));
    const key = mapDefinition.keySpawn;

    // Tiles: visible = full brightness, explored = dimmed, unexplored = black.
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const cls = classifyTile(state, tx, ty);
        if (cls === 'unexplored') continue;
        const px = tx * TILE_SIZE - ox;
        const py = ty * TILE_SIZE - oy;
        let sprite = tileSprite(tx, ty);
        if (!sprite) {
          drawSprite(ctx, SPRITES.floorTile, px, py, TILE_SIZE);
          sprite = state.doorOpen ? SPRITES.doorOpen : SPRITES.doorClosed;
        }
        drawSprite(ctx, sprite, px, py, TILE_SIZE);
        if (cls === 'explored') {
          ctx.fillStyle = DIM_OVERLAY;
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    // Entities: only on visible tiles.
    function drawIfVisible(sprite, tx, ty) {
      if (!state.visible.has(tileKey(tx, ty))) return;
      drawSprite(ctx, sprite, tx * TILE_SIZE - ox, ty * TILE_SIZE - oy, TILE_SIZE);
    }
    if (state.keyOnMap) drawIfVisible(SPRITES.key, key.x, key.y);
    drawIfVisible(SPRITES.queen, mapDefinition.queenSpawn.x, mapDefinition.queenSpawn.y);
    mapDefinition.princessSpawns.forEach(function (p) {
      drawIfVisible(SPRITES.princess, p.x, p.y);
    });
    state.monsters.forEach(function (m) {
      if (m.alive) drawIfVisible(MONSTER_TYPES[m.type].sprite, m.x, m.y);
    });
    drawSprite(
      ctx, SPRITES.daniel,
      state.daniel.x * TILE_SIZE - ox, state.daniel.y * TILE_SIZE - oy, TILE_SIZE
    );
    drawEffect(state, ox, oy);
  }

  // Fireball flying to the target, or a red fizzle puff over Daniel.
  function drawEffect(state, ox, oy) {
    const fx = state.effect;
    if (!fx) return;
    const t = Math.min(1, Math.max(0, (performance.now() - fx.startMs) / fx.duration));
    const half = TILE_SIZE / 2;
    if (fx.type === 'fireball') {
      const x = (fx.from.x + (fx.to.x - fx.from.x) * t) * TILE_SIZE + half - ox;
      const y = (fx.from.y + (fx.to.y - fx.from.y) * t) * TILE_SIZE + half - oy;
      const flick = Math.floor(performance.now() / 60) % 2 ? 1 : 0;
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath(); ctx.arc(x, y, 6 + flick, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
    } else {
      const x = fx.from.x * TILE_SIZE + half - ox;
      const y = fx.from.y * TILE_SIZE - oy;
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = '#8a8a99';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x + (i - 1) * 5, y - t * 14 - i * 2, 4 + i, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      drawCenteredText(ctx, '✖', x, y - 6 - t * 10, 'bold 16px monospace', '#ff5a4d');
    }
  }

  function drawQuiz(state) {
    const quiz = state.quiz;
    if (!quiz) return;
    const w = canvas.width;
    const h = canvas.height;
    const remaining = Math.max(0, QUIZ_TIME_MS - (performance.now() - quiz.startMs));
    const bw = 440;
    const bh = 250;
    const bx = (w - bw) / 2;
    const by = (h - bh) / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1a1030';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);
    drawCenteredText(ctx, 'FEITIÇO! Responda para lançar', w / 2, by + 20, 'bold 14px monospace', '#ffd23f');
    drawCenteredText(ctx, quiz.question.text, w / 2, by + 52, 'bold 16px monospace', '#ffffff');
    ctx.font = '15px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#9fe870';
    quiz.question.options.forEach(function (opt, i) {
      ctx.fillText((i + 1) + ') ' + opt, bx + 40, by + 88 + i * 24);
    });
    // Timer bar.
    const frac = remaining / QUIZ_TIME_MS;
    ctx.fillStyle = '#34343f';
    ctx.fillRect(bx + 20, by + bh - 28, bw - 40, 10);
    ctx.fillStyle = frac > 0.4 ? '#9fe870' : '#ff5a4d';
    ctx.fillRect(bx + 20, by + bh - 28, (bw - 40) * frac, 10);
    drawCenteredText(ctx, (remaining / 1000).toFixed(1) + 's  (teclas 1-5)', w / 2, by + bh - 10, '11px monospace', '#c8c8d8');
  }

  function drawHud(state) {
    const w = canvas.width;
    const h = canvas.height;
    // Top bar: HP, key indicator, mute state.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.fillRect(0, 0, w, 20);
    ctx.font = HUD_FONT;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = state.daniel.hp <= 6 ? '#ff5a4d' : '#ffffff';
    ctx.fillText('PV ' + formatHp(state.daniel.hp), 8, 10);
    if (state.daniel.hasKey) {
      drawSprite(ctx, SPRITES.key, 90, 4, 12);
      ctx.fillStyle = '#ffd23f';
      ctx.fillText('CHAVE', 106, 10);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = state.muted ? '#ff9f43' : '#9fe870';
    ctx.fillText(formatMuteIndicator(state.muted) + ' (M)', w - 8, 10);
    // Bottom bar: last message.
    if (state.message) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillRect(0, h - 20, w, 20);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(state.message, 8, h - 10);
    }
  }

  function drawEntry(timeMs) {
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cycle = ENTRY_SCENE_MS * ENTRY_SCENE_COUNT;
    const t = ((timeMs % cycle) + cycle) % cycle; // loops forever
    const scene = Math.floor(t / ENTRY_SCENE_MS);
    const local = (t % ENTRY_SCENE_MS) / ENTRY_SCENE_MS; // 0..1
    const bob = Math.floor(timeMs / 300) % 2 ? 2 : 0; // simple 2-frame bounce
    const S = 48;
    const sy = 130;

    ctx.fillStyle = '#0b0b14';
    ctx.fillRect(0, 0, w, h);
    // Dungeon backdrop: strip of wall and floor tiles.
    for (let x = 0; x < w; x += TILE_SIZE * 2) {
      drawSprite(ctx, SPRITES.wallTile, x, sy - 16, TILE_SIZE * 2);
      drawSprite(ctx, SPRITES.wallTile, x, sy + S, TILE_SIZE * 2);
      drawSprite(ctx, SPRITES.floorTile, x, sy + S + 32, TILE_SIZE * 2);
    }
    ctx.fillStyle = '#14141f';
    ctx.fillRect(0, sy + 16, w, S - 16 + 16);

    drawCenteredText(ctx, 'DANIEL DUNGEON', cx, 50, 'bold 32px monospace', '#ffd23f');

    let caption = '';
    if (scene === 0) {
      // Daniel walks into the dungeon.
      const dx = 60 + local * 200;
      drawSprite(ctx, SPRITES.daniel, dx, sy + bob, S);
      drawSprite(ctx, SPRITES.doorClosed, 420, sy, S);
      caption = 'O valente Daniel entra na masmorra...';
    } else if (scene === 1) {
      // A monster lurks and approaches.
      const mx = 440 - local * 80;
      drawSprite(ctx, SPRITES.daniel, 200, sy + bob, S);
      drawSprite(ctx, SPRITES.goblin, mx, sy + (bob ? 0 : 2), S);
      drawSprite(ctx, SPRITES.ogre, 520, sy + bob, S);
      caption = 'Monstros guardam seus corredores sombrios...';
    } else if (scene === 2) {
      // The captive queen and princesses.
      drawSprite(ctx, SPRITES.princess, 220, sy + bob, S);
      drawSprite(ctx, SPRITES.queen, 296, sy, S);
      drawSprite(ctx, SPRITES.princess, 372, sy + (bob ? 0 : 2), S);
      drawSprite(ctx, SPRITES.doorClosed, 450, sy, S);
      caption = 'A Rainha e suas filhas estão trancadas em uma cela.';
    } else if (scene === 3) {
      // The key and the rescue.
      drawSprite(ctx, SPRITES.key, 290, sy - 6 + bob, S);
      drawSprite(ctx, SPRITES.daniel, 200, sy + bob, S);
      caption = 'Encontre a chave. Liberte a família real!';
    } else {
      // Spell demo: question, fireball, monster defeated.
      const dx = 120;
      const mx = 440;
      drawSprite(ctx, SPRITES.daniel, dx, sy + bob, S);
      if (local < 0.25) {
        // Quiz bubble above Daniel.
        ctx.fillStyle = '#1a1030';
        ctx.fillRect(dx - 30, sy - 50, 110, 30);
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 2;
        ctx.strokeRect(dx - 30, sy - 50, 110, 30);
        drawCenteredText(ctx, '7 x 8 = ?', dx + 25, sy - 35, 'bold 14px monospace', '#ffffff');
        drawSprite(ctx, SPRITES.goblin, mx, sy + (bob ? 0 : 2), S);
      } else if (local < 0.6) {
        // Fireball flies from Daniel to the monster.
        const p = (local - 0.25) / 0.35;
        const fx = dx + S + (mx - dx - S) * p;
        const fy = sy + S / 2;
        drawSprite(ctx, SPRITES.goblin, mx, sy + (bob ? 0 : 2), S);
        ctx.fillStyle = '#ff7a1a';
        ctx.beginPath(); ctx.arc(fx, fy, 9 + (bob ? 1 : 0), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath(); ctx.arc(fx, fy, 4, 0, Math.PI * 2); ctx.fill();
      } else if (local < 0.75) {
        // Impact burst; the monster is gone.
        const p = (local - 0.6) / 0.15;
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = '#ff7a1a';
        ctx.beginPath(); ctx.arc(mx + S / 2, sy + S / 2, 12 + p * 26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath(); ctx.arc(mx + S / 2, sy + S / 2, 6 + p * 12, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (local >= 0.75) {
        drawCenteredText(ctx, 'Monstro derrotado!', mx + S / 2, sy + S / 2, 'bold 14px monospace', '#9fe870');
      }
      drawCenteredText(ctx, 'FEITIÇO (F / Espaço)', cx, 82, 'bold 14px monospace', '#ffd23f');
      drawCenteredText(ctx, 'Com um monstro à vista, aperte F ou Espaço: surge uma pergunta.', cx, 215, '13px monospace', '#ffffff');
      drawCenteredText(ctx, 'Responda em 10s com as teclas 1-5. Acertou: EPSO bolt mata o monstro.', cx, 235, '13px monospace', '#ffffff');
      drawCenteredText(ctx, 'Errou ou o tempo acabou: o feitiço falha e os monstros agem.', cx, 255, '13px monospace', '#ff9a8a');
    }
    if (scene !== 4) drawCenteredText(ctx, caption, cx, 230, '14px monospace', '#ffffff');

    // Blinking prompt.
    if (Math.floor(timeMs / 500) % 2 === 0) {
      drawCenteredText(ctx, 'Pressione Enter para começar', cx, 300, 'bold 20px monospace', '#9fe870');
    }
    drawCenteredText(
      ctx, 'Setas / WASD: mover   Ande contra um monstro: atacar   F/Espaço: feitiço   M: som',
      cx, 360, '12px monospace', '#c8c8d8'
    );
  }

  // Deterministic pseudo-random in [0,1) from an integer seed.
  function fwRand(n) {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  }

  // Looping fireworks: several staggered bursts that rise, explode and fade.
  const FW_COLORS = ['#ff5a4d', '#ffd23f', '#9fe870', '#4fc3f7', '#ff7eb6', '#c58bff'];
  function drawFireworks(timeMs) {
    const w = canvas.width;
    const LIFE = 1800;
    for (let slot = 0; slot < 6; slot++) {
      const shifted = timeMs + slot * 330;
      const n = Math.floor(shifted / LIFE);
      const p = (shifted % LIFE) / LIFE; // 0..1
      const seed = n * 7 + slot * 13;
      const x = 40 + fwRand(seed) * (w - 80);
      const y = 40 + fwRand(seed + 1) * 150;
      const color = FW_COLORS[Math.floor(fwRand(seed + 2) * FW_COLORS.length)];
      if (p < 0.3) {
        // Rocket rising from the bottom.
        const ry = canvas.height - (canvas.height - y) * (p / 0.3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x - 1, ry, 2, 6);
      } else {
        const e = (p - 0.3) / 0.7;
        ctx.globalAlpha = 1 - e;
        ctx.fillStyle = color;
        const count = 18;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          const r = e * 55;
          const px = x + Math.cos(a) * r;
          const py = y + Math.sin(a) * r + e * e * 20; // slight gravity
          ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawWin(timeMs) {
    const w = canvas.width;
    const cx = w / 2;
    const bob = Math.floor(timeMs / 300) % 2 ? 2 : 0;
    const S = 64;
    ctx.fillStyle = '#1a1030';
    ctx.fillRect(0, 0, w, canvas.height);
    drawFireworks(timeMs);
    drawCenteredText(ctx, 'VITÓRIA!', cx, 60, 'bold 36px monospace', '#ffd23f');
    drawSprite(ctx, SPRITES.daniel, cx - 180, 130 + bob, S);
    drawSprite(ctx, SPRITES.princess, cx - 100, 130, S);
    drawSprite(ctx, SPRITES.queen, cx - 32, 130 + bob, S);
    drawSprite(ctx, SPRITES.princess, cx + 36, 130, S);
    drawCenteredText(ctx, 'A família real foi resgatada!', cx, 240, 'bold 20px monospace', '#ffffff');
    if (Math.floor(timeMs / 500) % 2 === 0) {
      drawCenteredText(ctx, 'Pressione Enter para jogar novamente', cx, 320, 'bold 16px monospace', '#9fe870');
    }
  }

  function drawLose(timeMs) {
    const w = canvas.width;
    const cx = w / 2;
    ctx.fillStyle = '#2a0808';
    ctx.fillRect(0, 0, w, canvas.height);
    drawCenteredText(ctx, 'FIM DE JOGO', cx, 110, 'bold 40px monospace', '#ff5a4d');
    drawCenteredText(ctx, 'Daniel caiu na masmorra.', cx, 180, '16px monospace', '#ffffff');
    if (Math.floor(timeMs / 500) % 2 === 0) {
      drawCenteredText(ctx, 'Pressione Enter para reiniciar', cx, 260, 'bold 18px monospace', '#9fe870');
    }
  }

  // Draws one full frame for the given state. timeMs drives the animations.
  function render(state, timeMs) {
    ctx.imageSmoothingEnabled = false;
    const time = timeMs || 0;
    if (state.phase === 'entry') {
      drawEntry(time);
    } else if (state.phase === 'win') {
      drawWin(time);
    } else if (state.phase === 'lose') {
      drawLose(time);
    } else {
      drawWorld(state);
      drawHud(state);
      drawQuiz(state);
    }
  }

  return { ctx: ctx, render: render };
}

// ============================================================================
// AudioEngine
// ============================================================================

// Each id has fixed, distinct oscillator parameters. `notes` is a list of
// [frequencyHz, durationSeconds] played back to back.
const SOUND_IDS = {
  move: { wave: 'square', gain: 0.05, notes: [[220, 0.05]] },
  attack: { wave: 'sawtooth', gain: 0.09, notes: [[330, 0.04], [180, 0.08]] },
  hit: { wave: 'square', gain: 0.1, notes: [[140, 0.08], [100, 0.12]] },
  monsterDefeated: { wave: 'triangle', gain: 0.12, notes: [[300, 0.08], [200, 0.08], [120, 0.14]] },
  keyPickup: { wave: 'sine', gain: 0.12, notes: [[660, 0.07], [880, 0.12]] },
  doorOpen: { wave: 'triangle', gain: 0.12, notes: [[150, 0.1], [200, 0.1], [260, 0.12]] },
  victory: { wave: 'square', gain: 0.1, notes: [[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.3]] },
  fireball: { wave: 'sawtooth', gain: 0.1, notes: [[200, 0.1], [400, 0.1], [800, 0.15]] },
  fizzle: { wave: 'square', gain: 0.08, notes: [[300, 0.15], [200, 0.2], [100, 0.3]] },
  defeat: { wave: 'sawtooth', gain: 0.1, notes: [[330, 0.2], [247, 0.2], [185, 0.2], [110, 0.45]] }
};

let audioCtx = null;
let audioInitTried = false;
let muted = false;

// Creates the AudioContext on first call (resumes it if suspended). A missing
// or failing Web Audio API leaves audioCtx null; playSound then does nothing.
function ensureAudioContext() {
  try {
    if (!audioInitTried) {
      audioInitTried = true;
      const Ctor = (typeof window !== 'undefined') &&
        (window.AudioContext || window.webkitAudioContext);
      if (Ctor) audioCtx = new Ctor();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      const p = audioCtx.resume();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    }
  } catch (e) {
    audioCtx = null;
  }
  return audioCtx;
}

// Flips the mute flag (and mirrors it into `state` when given for the HUD).
function toggleMute(state) {
  muted = !muted;
  if (state) state.muted = muted;
  return muted;
}

// Plays the sound for `id`. Silent no-op when muted, unknown, or no audio.
function playSound(id) {
  if (muted || !audioCtx) return;
  const def = SOUND_IDS[id];
  if (!def) return;
  try {
    let t = audioCtx.currentTime;
    def.notes.forEach(function (note) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = def.wave;
      osc.frequency.value = note[0];
      gain.gain.setValueAtTime(def.gain, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + note[1]);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + note[1]);
      t += note[1];
    });
  } catch (e) {
    // Audio must never break the game.
  }
}

// ---- Entry screen music ----------------------------------------------------
// A short looping chiptune (A minor). Each step is one eighth note;
// 0 = rest. Lead is a square wave, bass a triangle wave.
const MUSIC_STEP_S = 0.2;
const MUSIC_LEAD = [
  440, 0, 523, 0, 659, 0, 523, 0, 587, 0, 523, 0, 494, 0, 392, 0,
  440, 0, 523, 0, 659, 0, 784, 0, 740, 0, 659, 0, 587, 0, 0, 0
];
const MUSIC_BASS = [
  110, 0, 110, 0, 110, 0, 110, 0, 98, 0, 98, 0, 98, 0, 98, 0,
  110, 0, 110, 0, 110, 0, 110, 0, 147, 0, 147, 0, 82, 0, 82, 0
];
const MUSIC_LOOKAHEAD_S = 0.3;

// Happy tune (C major, brisk) for the win screen.
const HAPPY_LEAD = [
  523, 659, 784, 1047, 784, 659, 784, 0, 698, 880, 1047, 1319, 1047, 880, 1047, 0,
  784, 988, 1175, 1568, 1319, 1175, 1047, 0, 880, 1047, 1319, 1047, 784, 0, 1047, 0
];
const HAPPY_BASS = [
  131, 0, 196, 0, 131, 0, 196, 0, 175, 0, 220, 0, 175, 0, 220, 0,
  196, 0, 247, 0, 196, 0, 247, 0, 131, 0, 196, 0, 131, 0, 131, 0
];
// Sad tune (A minor, slow, descending) for the game over screen.
const SAD_LEAD = [
  659, 0, 0, 587, 523, 0, 0, 494, 440, 0, 0, 392, 330, 0, 0, 0,
  349, 0, 0, 330, 294, 0, 0, 262, 247, 0, 0, 0, 220, 0, 0, 0
];
const SAD_BASS = [
  110, 0, 0, 0, 110, 0, 0, 0, 87, 0, 0, 0, 87, 0, 0, 0,
  73, 0, 0, 0, 73, 0, 0, 0, 82, 0, 0, 0, 55, 0, 0, 0
];
const MUSIC_TRACKS = {
  entry: { lead: MUSIC_LEAD, bass: MUSIC_BASS, step: MUSIC_STEP_S, leadWave: 'square' },
  win: { lead: HAPPY_LEAD, bass: HAPPY_BASS, step: 0.14, leadWave: 'square' },
  lose: { lead: SAD_LEAD, bass: SAD_BASS, step: 0.3, leadWave: 'triangle' }
};

let musicStep = 0;
let musicNextTime = 0;
let musicPhase = null;

function playMusicNote(freq, wave, gainValue, start, dur) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = wave;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(gainValue, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(start);
  osc.stop(start + dur);
}

// Call every frame. Schedules upcoming notes while the entry screen is shown
// (and sound is on); stops scheduling otherwise and restarts the loop later.
function updateMusic(state) {
  const track = MUSIC_TRACKS[state.phase];
  if (!audioCtx || muted || !track || audioCtx.state !== 'running') {
    musicNextTime = 0; // re-sync when the music resumes
    musicPhase = null;
    return;
  }
  try {
    const now = audioCtx.currentTime;
    if (musicPhase !== state.phase) {
      musicPhase = state.phase;
      musicNextTime = 0;
    }
    if (musicNextTime < now) {
      // End screens start after the short victory/defeat jingle.
      musicNextTime = now + (state.phase === 'entry' ? 0.05 : 1.0);
      musicStep = 0;
    }
    while (musicNextTime < now + MUSIC_LOOKAHEAD_S) {
      const i = musicStep % track.lead.length;
      if (track.lead[i]) playMusicNote(track.lead[i], track.leadWave, 0.04, musicNextTime, track.step * 1.6);
      if (track.bass[i]) playMusicNote(track.bass[i], 'triangle', 0.08, musicNextTime, track.step * 1.8);
      musicNextTime += track.step;
      musicStep += 1;
    }
  } catch (e) {
    // Audio must never break the game.
  }
}

// ============================================================================
// GameLoop
// ============================================================================

// Starts a fresh game in the playing phase (entry -> playing, win/lose ->
// playing). Uses restart() for a brand-new state, keeps the global mute flag.
function beginPlaying() {
  const state = restart();
  state.phase = 'playing';
  state.muted = muted;
  updateVisibility(state);
  return state;
}

// Handles one keydown for the given game ({ state }). Each keydown event,
// key repeats included, causes at most one attemptMove.
function handleKeyDown(game, event) {
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  const action = keyToAction(event.key);
  if (!action) return;

  ensureAudioContext(); // create/resume on first keypress

  const now = performance.now();
  if (action.type === 'cast') {
    event.preventDefault();
    if (!event.repeat) startSpell(game.state, now);
  } else if (action.type === 'answer') {
    event.preventDefault();
    if (game.state.quiz) answerSpell(game.state, action.index, now);
  } else if (action.type === 'move') {
    event.preventDefault();
    // Movement is locked while a quiz or spell animation is active.
    if (game.state.phase === 'playing' && !game.state.quiz && !game.state.effect) {
      // attemptMove sets the win/lose phase and plays victory/defeat sounds.
      attemptMove(game.state, action.dx, action.dy);
    }
    // entry, win and lose ignore movement keys.
  } else if (action.type === 'confirm') {
    event.preventDefault();
    if (event.repeat) return; // holding Enter must not skip the end screens
    if (game.state.phase !== 'playing') game.state = beginPlaying();
  } else if (action.type === 'mute') {
    toggleMute(game.state);
  }
}

// Wires input and the requestAnimationFrame render loop. Returns the game
// object ({ state }) or null when the renderer could not be created.
function startGameLoop(canvas) {
  const renderer = createRenderer(canvas);
  if (!renderer) return null;
  const game = { state: createInitialState() };

  document.addEventListener('keydown', function (event) {
    handleKeyDown(game, event);
  });

  // Browsers only allow audio after a user gesture: any key press or click
  // starts the entry music.
  document.addEventListener('keydown', function () { ensureAudioContext(); });
  document.addEventListener('pointerdown', function () { ensureAudioContext(); });

  // Touch buttons feed the same key handler the keyboard uses.
  const touchControls = document.getElementById('touch-controls');
  if (touchControls) {
    touchControls.addEventListener('pointerdown', function (event) {
      const btn = event.target.closest ? event.target.closest('button[data-key]') : null;
      if (!btn) return;
      event.preventDefault();
      handleKeyDown(game, {
        key: btn.getAttribute('data-key'),
        repeat: false,
        ctrlKey: false,
        altKey: false,
        metaKey: false,
        preventDefault: function () {}
      });
    });
  }

  function frame(timeMs) {
    game.state.muted = muted;
    updateMusic(game.state);
    updateSpell(game.state, performance.now());
    renderer.render(game.state, timeMs);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return game;
}

// ============================================================================
// Bootstrap
// ============================================================================

// Sizes the canvas element's CSS box to the largest size that fits the window
// at the native aspect ratio. The backing resolution (canvas.width/height) is
// left untouched so rendering stays pixel-exact.
function applyCanvasDisplaySize(canvas) {
  const aspect = (MAP_WIDTH * TILE_SIZE) / (MAP_HEIGHT * TILE_SIZE);
  const size = computeCanvasDisplaySize(window.innerWidth, window.innerHeight, aspect);
  canvas.style.width = Math.floor(size.width) + 'px';
  canvas.style.height = Math.floor(size.height) + 'px';
}

function bootstrap() {
  const canvasEl = document.getElementById('game');
  if (!canvasEl) return;
  applyCanvasDisplaySize(canvasEl);
  window.addEventListener('resize', function () {
    applyCanvasDisplaySize(canvasEl);
  });
  startGameLoop(canvasEl); // initial state is created in the 'entry' phase
  canvasEl.focus();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
}
