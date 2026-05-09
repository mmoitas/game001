// ─── Constants ────────────────────────────────────────────────────────────────

const TILE   = 48;
const COLS   = 20;
const ROWS   = 15;
const HUD_H  = 56;

// 0 = floor, 1 = wall/pillar
// Outer border only; interior walls are isolated single-tile pillars.
const MAP = [
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,1,0,0,1,0,0,0,0,1,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,1,0,1],
  [1,0,0,1,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,1],
  [1,0,1,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,1],
  [1,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,1,0,1],
  [1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
];

// ─── Item definitions ─────────────────────────────────────────────────────────
const ITEM_DEFS = {
  old_key:            { name: 'Old Key',            description: 'Tarnished iron, cold to the touch.',         iconColor: 0xd1d5db },
  mysterious_package: { name: 'Mysterious Package',  description: 'Wrapped in dark cloth. It pulses faintly.', iconColor: 0xd946ef },
};

const START = { col: 1, row: 1 };

// ─── World collectibles (clickable, pathfind-to-collect) ──────────────────────
const WORLD_ITEMS = [];

// ─── Treasure chest ───────────────────────────────────────────────────────────
// Runtime state (opened, sprite) is reset in create().
const CHEST = { col: 13, row: 7 };

// ─── Exit door ────────────────────────────────────────────────────────────────
// Embedded in the south wall. Runtime state (unlocked, sprite) reset in create().
const DOOR = { col: 10, row: 14 };

// ─── GameState ────────────────────────────────────────────────────────────────
const GameState = {
  quests: {
    leave_the_maze: {
      status: 'inactive', // 'inactive' | 'active' | 'completed'
      flags: {
        chestOpened:        false,
        purpleBoxCollected: false,
        bramMet:            false,
        keyReceived:        false,
        doorUnlocked:       false,
      },
    },
    find_the_elder: {
      status: 'inactive',
      flags: {
        elderFound:       false,
        letterDelivered:  false,
      },
    },
  },

  player: {
    xp:        0,
    level:     1,
    inventory: [], // array of item ID strings
  },

  // Global flags independent of any quest
  world: {},

  // ── Quest helpers ────────────────────────────────────────────────────────────
  startQuest(questId) {
    if (this.quests[questId]) this.quests[questId].status = 'active';
  },
  completeQuest(questId) {
    if (this.quests[questId]) this.quests[questId].status = 'completed';
  },
  setFlag(questId, flag, value) {
    if (this.quests[questId]) this.quests[questId].flags[flag] = value;
  },
  getFlag(questId, flag) {
    return this.quests[questId] ? this.quests[questId].flags[flag] : undefined;
  },
  isQuestActive(questId) {
    return !!this.quests[questId] && this.quests[questId].status === 'active';
  },

  // ── Full reset (called on every game (re)start) ──────────────────────────────
  reset() {
    for (const q of Object.values(this.quests)) {
      q.status = 'inactive';
      for (const k of Object.keys(q.flags)) q.flags[k] = false;
    }
    this.player.xp        = 0;
    this.player.level     = 1;
    this.player.inventory = [];
    this.world            = {};
  },
};

// ─── Inventory ────────────────────────────────────────────────────────────────
// Thin wrapper so call-sites stay unchanged; storage lives in GameState.player.
const Inventory = {
  add(id) {
    if (!ITEM_DEFS[id] || this.has(id)) return;
    GameState.player.inventory.push(id);
  },
  has(id) {
    return GameState.player.inventory.includes(id);
  },
  remove(id) {
    const i = GameState.player.inventory.indexOf(id);
    if (i !== -1) GameState.player.inventory.splice(i, 1);
  },
  clear() {
    GameState.player.inventory = [];
  },
};

// ─── NPC definitions ──────────────────────────────────────────────────────────
// Each NPC carries its own position, visuals, and dialogue tree.
// Runtime state (met, sprite, indicator) is stored here too and reset in create().

const NPCS = [
  {
    col: 10, row: 9,
    texture:    'npc_zara',
    name:       'Zara the Sage',
    accentColor: 0x7c3aed,
    nameColor:  '#a78bfa',
    portraitBg:  0x2d1b69,
    getStartNode: () => {
      const q = GameState.quests.leave_the_maze;
      if (q.status === 'completed')                                     return 'quest_complete';
      if (q.status === 'active' && Inventory.has('mysterious_package')) return 'start_has_package';
      if (q.status === 'active')                                        return 'start_quest_active';
      return 'start';
    },
    tree: {
      // ── First meeting ──────────────────────────────────────────────────────────
      start: {
        text: '"Oh! A living soul — at last.\nI am Zara. I came here seeking old writings\nand the passages sealed shut behind me.\nI have been trapped ever since."',
        choices: [
          { text: 'How long have you been here?', next: 'how_long'   },
          { text: 'I will help you get out.',      next: 'offer_help' },
          { text: 'Sorry. I cannot stop now.',     next: 'bye'        },
        ],
      },
      how_long: {
        text: '"Long enough to lose count of the days.\nThe torches never go out in here — it makes\ntime feel meaningless. I have tried every passage.\nNone of them open from the inside."',
        choices: [
          { text: 'There must be another way out.',  next: 'another_way' },
          { text: 'I will help you find it.',        next: 'offer_help'  },
        ],
      },
      another_way: {
        text: '"I think so, yes. When I first arrived I saw\na purple box inside one of the old chests.\nIt hummed — like it wanted to be found.\nI ran before I could take it. Foolish of me."',
        choices: [
          { text: 'What does the box do?',    next: 'box_explain' },
          { text: 'I will go and find it.',   next: 'offer_help'  },
        ],
      },
      box_explain: {
        text: '"I believe it holds some mechanism that\nunlocks the inner seals. The guild who built\nthis vault hid the key inside a container\nthat would be invisible to the greedy.\nOnly someone helping another would seek it."',
        choices: [
          { text: 'Then I will find it for you.', next: 'offer_help' },
          { text: 'Interesting. Farewell.',        next: 'bye'        },
        ],
      },

      // ── Quest accept / reject ──────────────────────────────────────────────────
      offer_help: {
        text: '"You would do that? Then please — find the\npurple box. It is hidden inside a chest\nsomewhere in the vault. You will know it\nby the faint violet glow. Will you look?"',
        choices: [
          {
            text: 'I will find it.',
            next: 'quest_accepted',
            action: () => { GameState.startQuest('leave_the_maze'); },
          },
          { text: 'Let me think on it.', next: 'bye' },
        ],
      },
      quest_accepted: {
        text: '"Thank you. Truly.\nOnce you have it, bring it to Bram —\nhe is somewhere to the west of here.\nHe will know what to do with it."',
        choices: [
          { text: 'I will not let you down. Farewell.', next: 'bye' },
        ],
      },

      // ── Quest in progress — no package yet ────────────────────────────────────
      start_quest_active: {
        text: '"You are back — without the box.\nDo not lose heart. It is out there somewhere,\nglowing purple inside an old chest.\nThe eastern side of the vault, I think."',
        choices: [
          { text: 'Can you be more specific?', next: 'quest_hint' },
          { text: 'I will keep looking.',       next: 'bye'        },
        ],
      },
      quest_hint: {
        text: '"When I first saw it, I was near the\nnorth-east — row three or so, perhaps\naround column fifteen. Look for the glow\nseeping through the chest lid."',
        choices: [
          { text: 'I will find it. Farewell.', next: 'bye' },
        ],
      },

      // ── Quest in progress — player has the package ─────────────────────────────
      start_has_package: {
        text: '"Wait — I can feel it. You have the box!\nPlease, take it to Bram right away.\nI do not know how long the seal will hold."',
        choices: [
          { text: 'I am going now. Farewell.', next: 'bye' },
        ],
      },

      // ── Quest complete ─────────────────────────────────────────────────────────
      quest_complete: {
        text: '"The passages... I felt them shift when\nBram used the box. I think the way out\nis opening. You may have saved my life."',
        choices: [
          { text: 'What was inside the box?',     next: 'quest_secret' },
          { text: 'Just be safe. Farewell.',       next: 'bye'          },
        ],
      },
      quest_secret: {
        text: '"An old seal — the guild\'s own mark.\nIt seems the vault was never meant to\ntrap anyone. It was protecting something.\nI hope we have not made a mistake."',
        choices: [
          { text: 'Farewell, Zara.', next: 'bye' },
        ],
      },

      // ── Lore branches ─────────────────────────────────────────────────────────
      about_vault: {
        text: '"The Sunken Vault was built by the explorer\'s\nguild generations ago. A treasury, they said.\nBut the deeper passages go far beyond\nwhat any treasury would need."',
        choices: [
          { text: 'What were they hiding?', next: 'who_hid' },
          { text: 'I see. Farewell.',        next: 'bye'     },
        ],
      },
      who_hid: {
        text: '"Nobody knows. The guild vanished.\nLeft no maps, no records — just sealed doors\nand old chests full of things that should not\nexist. I came to find answers. Instead, I found walls."',
        choices: [
          { text: 'I will help you find a way out.', next: 'offer_help' },
          { text: 'Grim. Farewell.',                  next: 'bye'        },
        ],
      },

      bye: {
        text: '"Please hurry. I have been alone here\nfor too long already."',
        choices: [],
      },
    },
  },

  {
    col: 5, row: 11,
    texture:    'npc_bram',
    name:       'Bram the Wanderer',
    accentColor: 0x0d9488,
    nameColor:  '#2dd4bf',
    portraitBg:  0x134e4a,
    getStartNode: () => {
      const q = GameState.quests.leave_the_maze;
      if (q.status === 'completed')                                     return 'start_quest_done';
      if (q.flags.keyReceived)                                          return 'start_key_given';
      if (q.status === 'active' && Inventory.has('mysterious_package')) return 'start_delivery';
      if (q.status === 'active')                                        return 'start_quest_known';
      return 'start';
    },
    tree: {
      // ── Player brings the purple box ───────────────────────────────────────────
      start_delivery: {
        text: '"Hold on — is that the box? The purple one?\nZara told me about it years ago.\nI cannot believe you actually found it."',
        choices: [
          {
            text: 'It is yours. Take it.',
            next: 'delivery_done',
            xpGain: 150,
            action: () => {
              Inventory.remove('mysterious_package');
              Inventory.add('old_key');
              GameState.setFlag('leave_the_maze', 'keyReceived', true);
              GameState.setFlag('leave_the_maze', 'bramMet',     true);
            },
          },
          { text: 'Not yet. Let me think.', next: 'bye' },
        ],
      },
      delivery_done: {
        text: '"There — just as I hoped. Inside the box\nwas a key I have been carrying for years\nwithout knowing what it opened.\nTake it. It unlocks the door out of this maze."',
        choices: [
          { text: 'Where is the door?',         next: 'door_hint' },
          { text: 'Thank you, Bram. Farewell.', next: 'bye'       },
        ],
      },
      door_hint: {
        text: '"I do not know exactly — I never found it.\nBut the key will fit only one lock.\nTry the walls that look different from the rest.\nYou will know it when you see it."',
        choices: [
          { text: 'I will find it. Farewell.', next: 'bye' },
        ],
      },

      // ── Player returns after receiving the key ─────────────────────────────────
      start_key_given: {
        text: '"You still have the key? Then the door\nis still out there waiting.\nDo not give up — I know it exists.\nI found the key, after all."',
        choices: [
          { text: 'Any idea where to look?', next: 'door_hint' },
          { text: 'I will keep searching.',   next: 'bye'       },
        ],
      },

      // ── Quest fully complete (door opened) ─────────────────────────────────────
      start_quest_done: {
        text: '"You found the door. You actually found it.\nNow go — and do not waste the chance\nI never had."',
        choices: [
          { text: 'I will. Farewell, Bram.', next: 'bye' },
        ],
      },

      // ── Quest active, player does not have the box yet ─────────────────────────
      start_quest_known: {
        text: '"Zara sent you? Then you are looking\nfor the purple box. I have not seen it,\nbut if she says it is here, it is here.\nKeep searching."',
        choices: [
          { text: 'Any idea where it could be?', next: 'quest_tips' },
          { text: 'Thanks, Bram. Farewell.',      next: 'bye'        },
        ],
      },
      quest_tips: {
        text: '"When I first arrived I saw a strange glow\nsomewhere east of centre — a chest\nthat hummed when I walked past.\nI was too afraid to open it."',
        choices: [
          { text: 'I will find it. Farewell.', next: 'bye' },
        ],
      },

      // ── First meeting ──────────────────────────────────────────────────────────
      start: {
        text: '"Psst — over here. Name is Bram.\nI wandered in looking for treasure\nand the way back sealed itself behind me.\nNow I just wait."',
        choices: [
          { text: 'How long have you been here?', next: 'stuck'  },
          { text: 'Know anything useful?',         next: 'useful' },
          { text: 'Sorry to hear it. Farewell.',   next: 'bye'    },
        ],
      },
      stuck: {
        text: '"Long enough. The vault plays tricks —\npassages that loop, doors that vanish.\nI gave up trying to map it.\nNow I just sit and wait for someone like you."',
        choices: [
          { text: 'Know anything useful?',    next: 'useful'  },
          { text: 'That is rough. Farewell.', next: 'bye'     },
        ],
      },
      useful: {
        text: '"There is a woman named Zara somewhere\nin the middle of the vault. She knows\nmore about this place than anyone.\nFind her before you do anything else."',
        choices: [
          { text: 'I will look for her. Farewell.', next: 'bye' },
        ],
      },
      bye: {
        text: '"Good luck. And if you find the way out —\nplease, send someone back for me."',
        choices: [],
      },
    },
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function px(col, row) {
  return { x: col * TILE + TILE / 2, y: row * TILE + TILE / 2 + HUD_H };
}

function isWall(col, row) {
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return true;
  return MAP[row][col] === 1;
}

// ─── GameScene ────────────────────────────────────────────────────────────────

class GameScene extends Phaser.Scene {
  constructor() { super({ key: 'GameScene' }); }

  create() {
    this.playerCol       = START.col;
    this.playerRow       = START.row;
    this.moving          = false;
    this.inDialogue      = false;
    this.inInventory     = false;
    this._activeNpc      = null;
    this._currentPath    = [];
    this._pathPending    = false;
    this._onPathComplete = null;
    this._dlgObjects     = null;

    // Reset all global state and per-NPC runtime state on every (re)start
    GameState.reset();
    NPCS.forEach(npc => { npc.met = false; npc.sprite = null; npc.indicator = null; });
    WORLD_ITEMS.forEach(wi => { wi.alive = true; wi.sprite = null; });
    CHEST.opened   = false; CHEST.sprite = null;
    DOOR.unlocked  = false; DOOR.sprite  = null;

    this._buildTextures();
    this._buildMap();
    this._buildWorldItems();
    this._buildChest();
    this._buildDoor();
    this._buildPlayer();
    this._buildNPCs();
    this._buildMarker();
    this._buildPathfinder();
    this._buildInput();

    this.scene.launch('UIScene');
  }

  // ── Textures ─────────────────────────────────────────────────────────────────

  _buildTextures() {
    const keys = ['floor', 'wall', 'player', 'npc_zara', 'npc_bram', 'chest_closed', 'chest_open', 'door_locked', 'door_open'];
    keys.forEach(k => { if (this.textures.exists(k)) this.textures.remove(k); });

    const g = this.add.graphics();
    const T = TILE;

    // Floor
    g.fillStyle(0xd4a96a); g.fillRect(0, 0, T, T);
    g.fillStyle(0xc49050); g.fillRect(0, 0, T, 2); g.fillRect(0, 0, 2, T);
    g.fillStyle(0xe8c080); g.fillRect(T - 2, 0, 2, T); g.fillRect(0, T - 2, T, 2);
    g.generateTexture('floor', T, T); g.clear();

    // Wall
    g.fillStyle(0x4e5566); g.fillRect(0, 0, T, T);
    g.fillStyle(0x3a3f4d);
    g.fillRect(0, T / 3, T, 2); g.fillRect(0, 2 * T / 3, T, 2);
    g.fillRect(T / 4, 0, 2, T / 3); g.fillRect(3 * T / 4, 0, 2, T / 3);
    g.fillRect(0, T / 3 + 2, 2, T / 3 - 2); g.fillRect(T / 2, T / 3 + 2, 2, T / 3 - 2);
    g.fillRect(T / 4, 2 * T / 3 + 2, 2, T / 3 - 2); g.fillRect(3 * T / 4, 2 * T / 3 + 2, 2, T / 3 - 2);
    g.fillStyle(0x6a7080); g.fillRect(0, 0, T, 1); g.fillRect(0, 0, 1, T);
    g.generateTexture('wall', T, T); g.clear();

    // Player – blue adventurer
    g.fillStyle(0x1d4ed8); g.fillRoundedRect(5, 5, T - 10, T - 10, 8);
    g.fillStyle(0x3b82f6); g.fillRoundedRect(7, 7, T - 14, T - 14, 7);
    g.fillStyle(0xfde68a); g.fillCircle(T / 2, T / 2 + 2, 10);
    g.fillStyle(0x92400e); g.fillRect(T / 2 - 9, T / 2 - 9, 18, 5);
    g.fillStyle(0x1e3a8a); g.fillCircle(T / 2 - 4, T / 2 + 1, 2); g.fillCircle(T / 2 + 4, T / 2 + 1, 2);
    g.fillStyle(0xef4444); g.fillRect(T / 2 - 3, T / 2 + 6, 6, 2);
    g.generateTexture('player', T, T); g.clear();

    // Zara – purple-robed sage, white hair, green eyes, gold diamond emblem
    g.fillStyle(0x5b21b6); g.fillRoundedRect(5, 5, T - 10, T - 10, 8);
    g.fillStyle(0x7c3aed); g.fillRoundedRect(7, 7, T - 14, T - 14, 7);
    g.fillStyle(0xfde68a); g.fillCircle(T / 2, T / 2 + 2, 10);
    g.fillStyle(0xe2e8f0); g.fillRect(T / 2 - 9, T / 2 - 9, 18, 6);
    g.fillStyle(0x10b981); g.fillCircle(T / 2 - 4, T / 2 + 1, 2); g.fillCircle(T / 2 + 4, T / 2 + 1, 2);
    g.fillStyle(0x92400e); g.fillRect(T / 2 - 3, T / 2 + 6, 6, 2);
    g.fillStyle(0xfbbf24);
    g.fillTriangle(T / 2, T - 20, T / 2 - 5, T - 14, T / 2 + 5, T - 14);
    g.fillTriangle(T / 2, T - 8,  T / 2 - 5, T - 14, T / 2 + 5, T - 14);
    g.generateTexture('npc_zara', T, T); g.clear();

    // Bram – teal-cloaked wanderer, gold hair, dark eyes, dagger emblem
    g.fillStyle(0x134e4a); g.fillRoundedRect(5, 5, T - 10, T - 10, 8);
    g.fillStyle(0x0f766e); g.fillRoundedRect(7, 7, T - 14, T - 14, 7);
    g.fillStyle(0xfde68a); g.fillCircle(T / 2, T / 2 + 2, 10);
    g.fillStyle(0xfbbf24); g.fillRect(T / 2 - 9, T / 2 - 9, 18, 5);
    g.fillStyle(0x1e3a8a); g.fillCircle(T / 2 - 4, T / 2 + 1, 2); g.fillCircle(T / 2 + 4, T / 2 + 1, 2);
    g.fillStyle(0x92400e); g.fillRect(T / 2 - 3, T / 2 + 6, 6, 2);
    g.fillStyle(0xd1d5db); g.fillRect(T / 2 - 1, T - 20, 2, 10); // dagger blade
    g.fillRect(T / 2 - 4, T - 19, 8, 2);                          // crossguard
    g.fillStyle(0x78350f); g.fillRect(T / 2 - 1, T - 10, 2, 5);   // handle
    g.generateTexture('npc_bram', T, T); g.clear();

    // Chest – closed
    // Shadow base
    g.fillStyle(0x2c0d00); g.fillRoundedRect(5, 20, T - 10, T - 23, 4);
    // Body
    g.fillStyle(0x78350f); g.fillRect(7, 30, T - 14, T - 34);
    // Body plank lines
    g.fillStyle(0x5c2708); g.fillRect(7, 38, T - 14, 1); g.fillRect(16, 30, 1, T - 34);
    // Lid
    g.fillStyle(0x92400e); g.fillRoundedRect(5, 18, T - 10, 14, 3);
    g.fillStyle(0xb45309); g.fillRect(5, 18, T - 10, 3);  // lid highlight
    // Gold band (lid–body seam)
    g.fillStyle(0xd97706); g.fillRect(4, 29, T - 8, 4);
    // Gold corner rivets
    g.fillStyle(0xfbbf24);
    g.fillCircle(9,  31, 2); g.fillCircle(T - 9, 31, 2);
    g.fillCircle(9,  T - 6, 2); g.fillCircle(T - 9, T - 6, 2);
    // Latch plate
    g.fillStyle(0xfbbf24); g.fillRoundedRect(T / 2 - 5, 20, 10, 8, 2);
    // Keyhole
    g.fillStyle(0x78350f); g.fillCircle(T / 2, 23, 2); g.fillRect(T / 2 - 1, 24, 2, 3);
    g.generateTexture('chest_closed', T, T); g.clear();

    // Chest – open (lid thrown back, purple glow inside)
    // Shadow base
    g.fillStyle(0x2c0d00); g.fillRoundedRect(5, 20, T - 10, T - 23, 4);
    // Body
    g.fillStyle(0x78350f); g.fillRect(7, 28, T - 14, T - 32);
    // Body plank lines
    g.fillStyle(0x5c2708); g.fillRect(7, 36, T - 14, 1); g.fillRect(16, 28, 1, T - 32);
    // Interior dark fill
    g.fillStyle(0x12011e); g.fillRect(9, 30, T - 18, T - 36);
    // Purple inner glow (two layers)
    g.fillStyle(0x4c1d95); g.fillCircle(T / 2, T / 2 + 4, 11);
    g.fillStyle(0x7c3aed); g.fillCircle(T / 2, T / 2 + 4,  7);
    g.fillStyle(0xd946ef); g.fillCircle(T / 2, T / 2 + 4,  3);
    // Gold band (lid–body seam)
    g.fillStyle(0xd97706); g.fillRect(4, 27, T - 8, 4);
    // Gold corner rivets
    g.fillStyle(0xfbbf24);
    g.fillCircle(9,  29, 2); g.fillCircle(T - 9, 29, 2);
    g.fillCircle(9,  T - 6, 2); g.fillCircle(T - 9, T - 6, 2);
    // Lid (swung to back — drawn flat at top of tile)
    g.fillStyle(0x92400e); g.fillRoundedRect(4, 6, T - 8, 13, 3);
    g.fillStyle(0xb45309); g.fillRect(4, 6, T - 8, 3);   // lid highlight
    g.fillStyle(0xd97706); g.fillRect(3, 17, T - 6, 3);  // gold band on lid edge
    g.generateTexture('chest_open', T, T); g.clear();

    // Door – locked (iron face set in stone, gold lock, red glow)
    g.fillStyle(0x4e5566); g.fillRect(0, 0, T, T);           // stone surround
    g.fillStyle(0x1f2937); g.fillRect(4, 4, T - 8, T - 8);   // iron door face
    g.fillStyle(0x111827); g.fillRect(6, 6, T / 2 - 9, T - 14); // left panel shadow
    g.fillRect(T / 2 + 1, 6, T / 2 - 9, T - 14, 2);
    g.fillStyle(0x374151); g.fillRect(4, T / 2 - 2, T - 8, 4); // centre band
    // Corner rivets
    g.fillStyle(0x6b7280);
    g.fillCircle(9, 9, 2); g.fillCircle(T - 9, 9, 2);
    g.fillCircle(9, T - 9, 2); g.fillCircle(T - 9, T - 9, 2);
    // Lock body
    g.fillStyle(0xfbbf24); g.fillRoundedRect(T / 2 - 5, T / 2 - 6, 10, 12, 2);
    // Keyhole
    g.fillStyle(0x1f2937);
    g.fillCircle(T / 2, T / 2 - 2, 2);
    g.fillRect(T / 2 - 1, T / 2 - 2, 2, 5);
    // Red locked-glow ring
    g.lineStyle(2, 0xef4444, 1); g.strokeCircle(T / 2, T / 2, 11);
    g.generateTexture('door_locked', T, T); g.clear();

    // Door – open (stone arch filled with warm golden light)
    g.fillStyle(0x4e5566); g.fillRect(0, 0, T, T);            // stone surround
    g.fillStyle(0xfef9c3); g.fillRect(4, 4, T - 8, T - 8);   // bright opening
    g.fillStyle(0xfde68a); g.fillRect(8, 8, T - 16, T - 16); // warm inner light
    g.fillStyle(0xfbbf24); g.fillCircle(T / 2, T / 2, 10);   // golden core
    g.fillStyle(0xfef3c7); g.fillCircle(T / 2, T / 2, 5);    // bright centre
    // Golden frame lines
    g.lineStyle(2, 0xfbbf24, 1);
    g.strokeRect(4, 4, T - 8, T - 8);
    g.generateTexture('door_open', T, T); g.clear();

    g.destroy();
  }

  // ── Map ──────────────────────────────────────────────────────────────────────

  _buildMap() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const { x, y } = px(c, r);
        this.add.image(x, y, MAP[r][c] === 1 ? 'wall' : 'floor').setDepth(0);
      }
    }
  }

  // ── Player ───────────────────────────────────────────────────────────────────

  _buildPlayer() {
    const { x, y } = px(this.playerCol, this.playerRow);
    this.player = this.add.image(x, y, 'player').setDepth(10);
  }

  // ── NPCs ─────────────────────────────────────────────────────────────────────

  _buildNPCs() {
    NPCS.forEach(npc => {
      const { x, y } = px(npc.col, npc.row);

      npc.sprite = this.add.image(x, y, npc.texture)
        .setDepth(5)
        .setInteractive({ useHandCursor: true });

      npc.sprite.on('pointerover', () => {
        npc.sprite.setTint(0xffee88);
        this.tweens.add({ targets: npc.sprite, scale: 1.12, duration: 120, ease: 'Back.easeOut' });
      });
      npc.sprite.on('pointerout', () => {
        npc.sprite.clearTint();
        this.tweens.add({ targets: npc.sprite, scale: 1, duration: 120, ease: 'Quad.easeOut' });
      });

      this.tweens.add({
        targets: npc.sprite, y: y - 4,
        duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
      });

      npc.indicator = this.add.text(x, y - TILE + 4, ' ! ', {
        fontSize: '13px', fontFamily: 'monospace',
        color: '#0f0e17', fontStyle: 'bold',
        backgroundColor: '#fbbf24',
        padding: { x: 4, y: 2 },
      }).setOrigin(0.5, 1).setDepth(12);

      this.tweens.add({
        targets: npc.indicator, y: y - TILE - 4,
        duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
      });
    });
  }

  // ── World collectibles ───────────────────────────────────────────────────────

  _buildWorldItems() {
    WORLD_ITEMS.forEach(wi => {
      const { x, y } = px(wi.col, wi.row);

      wi.sprite = this.add.image(x, y, 'world_key').setDepth(3)
        .setInteractive({ useHandCursor: true });

      wi.sprite.on('pointerover', () => wi.sprite.setTint(0xffee88));
      wi.sprite.on('pointerout',  () => wi.sprite.clearTint());
      wi.sprite.on('pointerdown', () => {
        if (this.inDialogue || this.inInventory) return;
        this._approachWorldItem(wi);
      });

      this.tweens.add({
        targets: wi.sprite, y: y - 5,
        duration: 900 + Math.random() * 300,
        yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
      });
    });
  }

  // ── Treasure chest ───────────────────────────────────────────────────────────

  _buildChest() {
    const { x, y } = px(CHEST.col, CHEST.row);

    CHEST.sprite = this.add.image(x, y, 'chest_closed').setDepth(3)
      .setInteractive({ useHandCursor: true });

    // Idle bob
    this.tweens.add({
      targets: CHEST.sprite, y: y - 4,
      duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });

    CHEST.sprite.on('pointerover', () => CHEST.sprite.setTint(0xffee88));
    CHEST.sprite.on('pointerout',  () => CHEST.sprite.clearTint());
    CHEST.sprite.on('pointerdown', () => {
      if (this.inDialogue || this.inInventory) return;
      this._approachChest();
    });
  }

  _approachChest() {
    if (CHEST.opened) return;

    // Already adjacent — open immediately
    const dc = Math.abs(this.playerCol - CHEST.col);
    const dr = Math.abs(this.playerRow - CHEST.row);
    if (dc + dr === 1) { this._openChest(); return; }

    // Walk to the nearest open tile beside the chest
    const candidates = [
      { col: CHEST.col + 1, row: CHEST.row },
      { col: CHEST.col - 1, row: CHEST.row },
      { col: CHEST.col,     row: CHEST.row + 1 },
      { col: CHEST.col,     row: CHEST.row - 1 },
    ].filter(c => !isWall(c.col, c.row));

    if (!candidates.length) return;

    candidates.sort((a, b) =>
      (Math.abs(a.col - this.playerCol) + Math.abs(a.row - this.playerRow)) -
      (Math.abs(b.col - this.playerCol) + Math.abs(b.row - this.playerRow))
    );

    this._walkToward(candidates[0].col, candidates[0].row, () => this._openChest());
  }

  _openChest() {
    if (CHEST.opened) return;

    if (!GameState.isQuestActive('leave_the_maze')) {
      const ui = this.scene.get('UIScene');
      if (ui) ui.showHint('The chest is sealed tight.');
      return;
    }

    CHEST.opened = true;
    GameState.setFlag('leave_the_maze', 'chestOpened',        true);
    GameState.setFlag('leave_the_maze', 'purpleBoxCollected', true);

    // Opening animation: brief rattle then swap texture
    this.tweens.killTweensOf(CHEST.sprite);
    this.tweens.add({
      targets: CHEST.sprite,
      x: CHEST.sprite.x + 4, duration: 40, yoyo: true, repeat: 3, ease: 'Linear',
      onComplete: () => {
        CHEST.sprite.setTexture('chest_open').clearTint();

        // Purple particle burst
        const cx = CHEST.sprite.x;
        const cy = CHEST.sprite.y;
        for (let i = 0; i < 12; i++) {
          const s = this.add.graphics().setDepth(15);
          s.fillStyle(i % 2 === 0 ? 0xd946ef : 0x7c3aed);
          s.fillCircle(0, 0, i < 6 ? 4 : 3);
          s.x = cx; s.y = cy;
          const a = (i / 12) * Math.PI * 2;
          this.tweens.add({
            targets: s,
            x: cx + Math.cos(a) * 44, y: cy + Math.sin(a) * 44,
            alpha: 0, scaleX: 0, scaleY: 0, duration: 480,
            onComplete: () => s.destroy(),
          });
        }

        // Collect item
        Inventory.add('mysterious_package');
        const ui = this.scene.get('UIScene');
        if (ui) {
          ui.showHint('Found: Mysterious Package  [ QUEST ITEM ]');
          ui.refreshInventory();
        }
      },
    });
  }

  // ── Exit door ────────────────────────────────────────────────────────────────

  _buildDoor() {
    const { x, y } = px(DOOR.col, DOOR.row);

    DOOR.sprite = this.add.image(x, y, 'door_locked').setDepth(2)
      .setInteractive({ useHandCursor: true });

    // Subtle pulse so the player notices it
    this.tweens.add({
      targets: DOOR.sprite, alpha: 0.82,
      duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });

    DOOR.sprite.on('pointerover', () => DOOR.sprite.setTint(0xffee88));
    DOOR.sprite.on('pointerout',  () => DOOR.sprite.clearTint());
    DOOR.sprite.on('pointerdown', () => {
      if (this.inDialogue || this.inInventory) return;
      this._approachDoor();
    });
  }

  _approachDoor() {
    if (DOOR.unlocked) return;

    const dc = Math.abs(this.playerCol - DOOR.col);
    const dr = Math.abs(this.playerRow - DOOR.row);
    if (dc + dr === 1) { this._tryDoor(); return; }

    // Walk to the nearest walkable tile beside the door
    const candidates = [
      { col: DOOR.col + 1, row: DOOR.row },
      { col: DOOR.col - 1, row: DOOR.row },
      { col: DOOR.col,     row: DOOR.row + 1 },
      { col: DOOR.col,     row: DOOR.row - 1 },
    ].filter(c => !isWall(c.col, c.row));

    if (!candidates.length) return;

    candidates.sort((a, b) =>
      (Math.abs(a.col - this.playerCol) + Math.abs(a.row - this.playerRow)) -
      (Math.abs(b.col - this.playerCol) + Math.abs(b.row - this.playerRow))
    );

    this._walkToward(candidates[0].col, candidates[0].row, () => this._tryDoor());
  }

  _tryDoor() {
    if (DOOR.unlocked) return;

    if (!Inventory.has('old_key')) {
      // Rattle the door and hint
      this.tweens.add({
        targets: DOOR.sprite,
        x: DOOR.sprite.x + 5, duration: 45, yoyo: true, repeat: 4, ease: 'Linear',
      });
      const ui = this.scene.get('UIScene');
      if (ui) ui.showHint("It's locked. You need a key.");
      return;
    }

    this._unlockDoor();
  }

  _unlockDoor() {
    DOOR.unlocked = true;
    GameState.setFlag('leave_the_maze', 'doorUnlocked', true);
    GameState.completeQuest('leave_the_maze');

    this.tweens.killTweensOf(DOOR.sprite);

    // Flash white three times, then reveal the open door
    this.tweens.add({
      targets: DOOR.sprite,
      alpha: 0, duration: 90, yoyo: true, repeat: 2, ease: 'Linear',
      onComplete: () => {
        DOOR.sprite.setTexture('door_open').setAlpha(1).clearTint();

        // Golden particle burst
        const cx = DOOR.sprite.x;
        const cy = DOOR.sprite.y;
        for (let i = 0; i < 16; i++) {
          const s = this.add.graphics().setDepth(15);
          const colors = [0xfbbf24, 0xfde68a, 0xfef3c7];
          s.fillStyle(colors[i % 3]); s.fillCircle(0, 0, i < 8 ? 5 : 3);
          s.x = cx; s.y = cy;
          const a = (i / 16) * Math.PI * 2;
          this.tweens.add({
            targets: s,
            x: cx + Math.cos(a) * 56, y: cy + Math.sin(a) * 56,
            alpha: 0, scaleX: 0, scaleY: 0, duration: 650,
            onComplete: () => s.destroy(),
          });
        }

        // Brief pause then transition to win screen
        this.time.delayedCall(900, () => {
          const ui = this.scene.get('UIScene');
          if (ui) ui.showEscape();
        });
      },
    });
  }

  _approachWorldItem(wi) {
    if (!wi.alive) return;
    if (this.playerCol === wi.col && this.playerRow === wi.row) {
      this._collectWorldItem(wi);
      return;
    }
    this._walkToward(wi.col, wi.row, () => this._collectWorldItem(wi));
  }

  _collectWorldItem(wi) {
    if (!wi.alive) return;
    wi.alive = false;
    Inventory.add(wi.id);

    this.tweens.killTweensOf(wi.sprite);
    this.tweens.add({
      targets: wi.sprite, scaleX: 0, scaleY: 0, y: wi.sprite.y - 28, alpha: 0,
      duration: 300, ease: 'Back.easeIn',
      onComplete: () => wi.sprite.setVisible(false),
    });

    const cx = wi.sprite.x;
    const cy = wi.sprite.y;
    const sparkColor = wi.isQuestItem ? 0xd946ef : 0xd1d5db;
    for (let i = 0; i < 8; i++) {
      const s = this.add.graphics().setDepth(15);
      s.fillStyle(sparkColor); s.fillCircle(0, 0, wi.isQuestItem ? 4 : 3);
      s.x = cx; s.y = cy;
      const a = (i / 8) * Math.PI * 2;
      this.tweens.add({
        targets: s,
        x: cx + Math.cos(a) * 36, y: cy + Math.sin(a) * 36,
        alpha: 0, scaleX: 0, scaleY: 0, duration: 380,
        onComplete: () => s.destroy(),
      });
    }

    const def = ITEM_DEFS[wi.id];
    const ui  = this.scene.get('UIScene');
    if (ui) { ui.showHint(`Found: ${def.name}${wi.isQuestItem ? '  [ QUEST ITEM ]' : ''}`); ui.refreshInventory(); }
  }

  // ── Marker ───────────────────────────────────────────────────────────────────

  _buildMarker() {
    this._markerGraphics = this.add.graphics().setDepth(1).setAlpha(0);
  }

  _setMarker(col, row) {
    const { x, y } = px(col, row);
    this._markerGraphics.clear();
    this._markerGraphics.lineStyle(2, 0x60a5fa, 1);
    this._markerGraphics.strokeRect(x - TILE / 2 + 1, y - TILE / 2 + 1, TILE - 2, TILE - 2);
    this._markerGraphics.fillStyle(0x3b82f6, 0.3);
    this._markerGraphics.fillRect(x - TILE / 2 + 1, y - TILE / 2 + 1, TILE - 2, TILE - 2);
    this.tweens.killTweensOf(this._markerGraphics);
    this._markerGraphics.setAlpha(1);
    this.tweens.add({
      targets: this._markerGraphics,
      alpha: { from: 1, to: 0.35 },
      duration: 480, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });
  }

  _clearMarker() {
    this.tweens.killTweensOf(this._markerGraphics);
    this._markerGraphics.setAlpha(0).clear();
  }

  // ── Pathfinder ───────────────────────────────────────────────────────────────

  _buildPathfinder() {
    this.easystar = new EasyStar.js();
    this.easystar.setGrid(MAP);
    this.easystar.setAcceptableTiles([0]);
  }

  // ── Input ────────────────────────────────────────────────────────────────────

  _buildInput() {
    const DIR_MAP = {
      ArrowUp: [0, -1], KeyW: [0, -1],
      ArrowDown: [0, 1], KeyS: [0, 1],
      ArrowLeft: [-1, 0], KeyA: [-1, 0],
      ArrowRight: [1, 0], KeyD: [1, 0],
    };

    this.input.keyboard.on('keydown', (e) => {
      if (this.inDialogue) return;
      if (e.code === 'KeyI') {
        const ui = this.scene.get('UIScene');
        if (ui) ui._toggleInventory();
        return;
      }
      if (e.code === 'KeyQ') {
        const ui = this.scene.get('UIScene');
        if (ui) ui._toggleQuestLog();
        return;
      }
      if (this.inInventory) return;
      const dir = DIR_MAP[e.code];
      if (dir) {
        this._currentPath    = [];
        this._pathPending    = false;
        this._onPathComplete = null;
        this._clearMarker();
        if (!this.moving) this._tryMove(dir[0], dir[1]);
      }
    });

    this.input.on('pointerdown', (pointer) => {
      if (this.inDialogue || this.inInventory) return;
      const col = Math.floor(pointer.x / TILE);
      const row = Math.floor((pointer.y - HUD_H) / TILE);
      if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return;

      const hitNpc = NPCS.find(npc => col === npc.col && row === npc.row);
      if (hitNpc) { this._approachNPC(hitNpc); return; }

      if (col === CHEST.col && row === CHEST.row) { this._approachChest(); return; }
      if (col === DOOR.col  && row === DOOR.row)  { this._approachDoor();  return; }

      if (isWall(col, row)) return;
      if (col === this.playerCol && row === this.playerRow) return;

      this._walkToward(col, row, null);
    });
  }

  // ── Movement ─────────────────────────────────────────────────────────────────

  _tryMove(dc, dr) {
    const nc = this.playerCol + dc;
    const nr = this.playerRow + dr;

    if (isWall(nc, nr)) {
      const { x, y } = px(this.playerCol, this.playerRow);
      this.tweens.add({
        targets: this.player,
        x: x + dc * 6, y: y + dr * 6,
        duration: 60, yoyo: true, ease: 'Power2',
      });
      return;
    }

    if (dc < 0) this.player.setFlipX(true);
    if (dc > 0) this.player.setFlipX(false);

    this.playerCol = nc;
    this.playerRow = nr;
    const { x, y } = px(nc, nr);

    this.moving = true;
    this.tweens.add({
      targets: this.player, x, y,
      duration: 90, ease: 'Quad.easeOut',
      onComplete: () => {
        this.moving = false;
        this._checkCell();
        if (this._pathPending && this._currentPath.length > 0) {
          this._pathPending = false;
          this._walkNextPathStep();
        }
      },
    });
  }

  _walkToward(col, row, onArrival) {
    this._currentPath    = [];
    this._pathPending    = false;
    this._onPathComplete = null;
    this._clearMarker();
    this._setMarker(col, row);

    this.easystar.findPath(this.playerCol, this.playerRow, col, row, (path) => {
      if (!path || path.length <= 1) { this._clearMarker(); return; }
      // Expand diagonal steps into two axis-aligned steps (horizontal then vertical)
      const expanded = [];
      for (let i = 1; i < path.length; i++) {
        const prev = i === 1 ? { x: this.playerCol, y: this.playerRow } : path[i - 1];
        const cur  = path[i];
        const dc   = cur.x - prev.x;
        const dr   = cur.y - prev.y;
        if (dc !== 0 && dr !== 0) {
          expanded.push({ x: prev.x + dc, y: prev.y });
          expanded.push({ x: prev.x + dc, y: prev.y + dr });
        } else {
          expanded.push(cur);
        }
      }
      this._currentPath    = expanded;
      this._onPathComplete = onArrival || null;
      this._pathPending    = true;
      if (!this.moving) {
        this._pathPending = false;
        this._walkNextPathStep();
      }
    });
    this.easystar.calculate();
  }

  _walkNextPathStep() {
    if (!this._currentPath || this._currentPath.length === 0) {
      this._clearMarker();
      if (this._onPathComplete) {
        const cb = this._onPathComplete;
        this._onPathComplete = null;
        cb();
      }
      return;
    }

    const next = this._currentPath.shift();
    const dc   = next.x - this.playerCol;
    const dr   = next.y - this.playerRow;

    if (dc < 0) this.player.setFlipX(true);
    if (dc > 0) this.player.setFlipX(false);

    this.playerCol = next.x;
    this.playerRow = next.y;
    const { x, y } = px(next.x, next.y);

    this.moving = true;
    this.tweens.add({
      targets: this.player, x, y,
      duration: 90, ease: 'Quad.easeOut',
      onComplete: () => {
        this.moving = false;
        this._checkCell();
        this._walkNextPathStep();
      },
    });
  }

  // ── NPC interaction ──────────────────────────────────────────────────────────

  _approachNPC(npc) {
    if (this.inDialogue) return;

    const absDc = Math.abs(this.playerCol - npc.col);
    const absDr = Math.abs(this.playerRow - npc.row);
    if (absDc + absDr === 1) { this._startDialogue(npc); return; }

    const candidates = [
      { col: npc.col + 1, row: npc.row },
      { col: npc.col - 1, row: npc.row },
      { col: npc.col,     row: npc.row + 1 },
      { col: npc.col,     row: npc.row - 1 },
    ].filter(c => !isWall(c.col, c.row));

    if (!candidates.length) return;

    candidates.sort((a, b) =>
      (Math.abs(a.col - this.playerCol) + Math.abs(a.row - this.playerRow)) -
      (Math.abs(b.col - this.playerCol) + Math.abs(b.row - this.playerRow))
    );

    this._walkToward(candidates[0].col, candidates[0].row, () => this._startDialogue(npc));
  }

  _startDialogue(npc) {
    if (this.inDialogue) return;
    this.inDialogue      = true;
    this._activeNpc      = npc;
    this._currentPath    = [];
    this._pathPending    = false;
    this._onPathComplete = null;
    this._clearMarker();
    this._currentNodeId  = npc.getStartNode ? npc.getStartNode() : 'start';
    this._dlgChoiceBtns  = [];

    // Face each other
    npc.sprite.setFlipX(this.playerCol < npc.col);
    this.player.setFlipX(this.playerCol > npc.col);

    // Hide ! bubble on first contact
    if (npc.indicator) {
      this.tweens.killTweensOf(npc.indicator);
      npc.indicator.setVisible(false);
    }

    // ── Panel ───────────────────────────────────────────────────────────────
    const bx = 10;
    const by = HUD_H + ROWS * TILE - 168;
    const bw = COLS * TILE - 20;
    const bh = 160;
    this._dlgLayout = { bx, by, bw, bh };

    const bg = this.add.graphics().setDepth(50);
    bg.fillStyle(0x0d0c1a, 0.95);
    bg.fillRoundedRect(bx, by, bw, bh, 10);
    bg.lineStyle(2, npc.accentColor, 1);
    bg.strokeRoundedRect(bx, by, bw, bh, 10);
    bg.fillStyle(npc.portraitBg, 1);
    bg.fillRoundedRect(bx + 8, by + 8, 76, 76, 8);
    bg.lineStyle(1, npc.accentColor, 0.7);
    bg.strokeRoundedRect(bx + 8, by + 8, 76, 76, 8);

    const portrait = this.add.image(bx + 46, by + 46, npc.texture)
      .setDepth(51).setScale(76 / TILE);

    const nameLabel = this.add.text(bx + 46, by + 90, npc.name, {
      fontSize: '10px', fontFamily: 'monospace', color: npc.nameColor,
    }).setOrigin(0.5, 0).setDepth(51);

    this._dlgText = this.add.text(bx + 96, by + 12, '', {
      fontSize: '14px', fontFamily: 'monospace', color: '#e2e8f0',
      wordWrap: { width: bw - 112 }, lineSpacing: 5,
    }).setDepth(51);

    this._dlgObjects = [bg, portrait, nameLabel, this._dlgText];

    if (npc.met) {
      const skipBtn = this.add.text(bx + bw - 12, by + bh - 12, '[ Skip ]', {
        fontSize: '12px', fontFamily: 'monospace', color: '#6b7280',
      }).setOrigin(1, 1).setDepth(51).setInteractive({ useHandCursor: true });
      skipBtn.on('pointerover', () => skipBtn.setColor('#fbbf24'));
      skipBtn.on('pointerout',  () => skipBtn.setColor('#6b7280'));
      skipBtn.on('pointerdown', () => this._closeDialogue());
      this._dlgObjects.push(skipBtn);
    }

    this._showDialogueNode();
  }

  _showDialogueNode() {
    const { bx, by, bw, bh } = this._dlgLayout;
    const node = this._activeNpc.tree[this._currentNodeId];

    this._dlgText.setText(node.text);

    this._dlgChoiceBtns.forEach(b => b.destroy());
    this._dlgChoiceBtns = [];

    const bottomY = by + bh - 12;
    const lineH   = 22;
    const textX   = bx + 96;

    if (node.choices.length === 0) {
      const btn = this._makeDialogueBtn(textX, bottomY, '[ Close ]', '#6b7280',
        () => this._closeDialogue());
      this._dlgChoiceBtns.push(btn);
      return;
    }

    const n = node.choices.length;
    node.choices.forEach((choice, i) => {
      const y   = bottomY - (n - 1 - i) * lineH;
      const btn = this._makeDialogueBtn(textX, y, '▶  ' + choice.text, '#86efac',
        () => {
          if (choice.action) choice.action();
          if (choice.xpGain) this._awardXP(choice.xpGain);
          const ui = this.scene.get('UIScene');
          if (ui) ui.refreshInventory();
          this._navigateTo(choice.next);
        });
      this._dlgChoiceBtns.push(btn);
    });
  }

  _makeDialogueBtn(x, y, label, color, onClick) {
    const btn = this.add.text(x, y, label, {
      fontSize: '13px', fontFamily: 'monospace', color,
    }).setOrigin(0, 1).setDepth(51).setInteractive({ useHandCursor: true });
    btn.on('pointerover', () => btn.setColor('#fbbf24'));
    btn.on('pointerout',  () => btn.setColor(color));
    btn.on('pointerdown', onClick);
    return btn;
  }

  _navigateTo(nextId) {
    const node = this._activeNpc.tree[nextId];
    if (!node) { this._closeDialogue(); return; }
    this._currentNodeId = nextId;
    this._showDialogueNode();
  }

  _closeDialogue() {
    if (this._activeNpc) this._activeNpc.met = true;
    this._activeNpc = null;
    this.inDialogue = false;
    this._dlgChoiceBtns.forEach(b => b.destroy());
    this._dlgChoiceBtns = [];
    if (this._dlgObjects) {
      this._dlgObjects.forEach(o => o.destroy());
      this._dlgObjects = null;
    }
  }

  // ── Cell logic ───────────────────────────────────────────────────────────────

  _checkCell() {
    WORLD_ITEMS.forEach(wi => {
      if (wi.alive && wi.col === this.playerCol && wi.row === this.playerRow) {
        this._collectWorldItem(wi);
      }
    });
  }

  _awardXP(amount) {
    GameState.player.xp += amount;
    const ui = this.scene.get('UIScene');
    if (ui) ui.setXP(GameState.player.xp);

    const cx  = this.scale.width / 2;
    const cy  = HUD_H + Math.floor((ROWS * TILE - 168) / 2);
    const txt = this.add.text(cx, cy, `+${amount} XP`, {
      fontSize: '36px', fontFamily: 'monospace',
      color: '#fbbf24', fontStyle: 'bold',
      stroke: '#78350f', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(100);

    this.tweens.add({
      targets: txt,
      y: cy - 90,
      alpha: 0,
      duration: 1600,
      ease: 'Quad.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

}

// ─── UIScene ──────────────────────────────────────────────────────────────────

class UIScene extends Phaser.Scene {
  constructor() { super({ key: 'UIScene' }); }

  create() {
    const W = this.scale.width;

    const bar = this.add.graphics();
    bar.fillStyle(0x12111e, 1);
    bar.fillRect(0, 0, W, HUD_H);
    bar.lineStyle(2, 0x4f46e5, 1);
    bar.strokeRect(0, HUD_H - 2, W, 2);

    this.add.text(16, HUD_H / 2, 'TREASURE HUNT', {
      fontSize: '20px', fontFamily: 'monospace',
      color: '#fbbf24', fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    const bagBtn = this.add.text(214, HUD_H / 2, '[BAG]', {
      fontSize: '13px', fontFamily: 'monospace', color: '#c4b5fd',
    }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
    bagBtn.on('pointerover', () => bagBtn.setColor('#fbbf24'));
    bagBtn.on('pointerout',  () => bagBtn.setColor('#c4b5fd'));
    bagBtn.on('pointerdown', () => this._toggleInventory());

    const logBtn = this.add.text(268, HUD_H / 2, '[LOG]', {
      fontSize: '13px', fontFamily: 'monospace', color: '#6ee7b7',
    }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
    logBtn.on('pointerover', () => logBtn.setColor('#fbbf24'));
    logBtn.on('pointerout',  () => logBtn.setColor('#6ee7b7'));
    logBtn.on('pointerdown', () => this._toggleQuestLog());

    this.hintText = this.add.text(W / 2, HUD_H / 2,
      'WASD / Click to move  ·  [I] Bag  ·  [Q] Quests', {
      fontSize: '11px', fontFamily: 'monospace', color: '#6b7280',
    }).setOrigin(0.5, 0.5);

    this._inventoryOpen    = false;
    this._inventoryObjects = [];
    this._questLogOpen     = false;
    this._questLogObjects  = [];

    // XP / Level widget — top-right of game area, below HUD
    const xw = 128, xh = 44;
    const xx = W - xw - 8, xy = HUD_H + 8;
    const xpBg = this.add.graphics().setDepth(20);
    xpBg.fillStyle(0x0d0c1a, 0.88);
    xpBg.fillRoundedRect(xx, xy, xw, xh, 6);
    xpBg.lineStyle(1, 0x4f46e5, 0.6);
    xpBg.strokeRoundedRect(xx, xy, xw, xh, 6);

    this._xpLevelText = this.add.text(xx + 8, xy + 6, 'LV  1', {
      fontSize: '14px', fontFamily: 'monospace', color: '#fbbf24', fontStyle: 'bold',
    }).setDepth(21);

    this._xpValueText = this.add.text(xx + 8, xy + 25, '0 / 500 XP', {
      fontSize: '10px', fontFamily: 'monospace', color: '#94a3b8',
    }).setDepth(21);

    this._currentLevel = 1;
  }

  showHint(msg) {
    if (this.hintText) this.hintText.setText(msg).setColor('#86efac');
  }

  _toggleInventory() {
    if (this._inventoryOpen) this._closeInventory();
    else this._openInventory();
  }

  _openInventory() {
    if (this._inventoryOpen) return;
    this._inventoryOpen = true;
    const gs = this.scene.get('GameScene');
    if (gs) gs.inInventory = true;

    const W  = this.scale.width;
    const H  = this.scale.height;
    const pw = 580, ph = 242;
    const px = (W - pw) / 2;
    const py = HUD_H + (H - HUD_H - ph) / 2;
    const NC = 5, slotW = 100, slotH = 82;
    const gridX = px + (pw - NC * slotW) / 2;
    const gridY = py + 48;
    const obs   = this._inventoryObjects;

    // Dim
    const dim = this.add.graphics().setDepth(60);
    dim.fillStyle(0x000000, 0.55);
    dim.fillRect(0, 0, W, H);
    dim.setInteractive(new Phaser.Geom.Rectangle(0, 0, W, H), Phaser.Geom.Rectangle.Contains);
    dim.on('pointerdown', () => this._closeInventory());
    obs.push(dim);

    // Panel
    const panel = this.add.graphics().setDepth(61);
    panel.fillStyle(0x16121f, 1);
    panel.fillRoundedRect(px, py, pw, ph, 10);
    panel.lineStyle(2, 0xfbbf24, 1);
    panel.strokeRoundedRect(px, py, pw, ph, 10);
    panel.lineStyle(1, 0x3d2a00, 1);
    panel.strokeRoundedRect(px + 4, py + 4, pw - 8, ph - 8, 7);
    panel.setInteractive(new Phaser.Geom.Rectangle(px, py, pw, ph), Phaser.Geom.Rectangle.Contains);
    obs.push(panel);

    // Gold corner accents
    const corners = this.add.graphics().setDepth(62);
    corners.fillStyle(0xfbbf24, 1);
    for (const [cx, cy] of [[px, py], [px + pw, py], [px, py + ph], [px + pw, py + ph]]) {
      corners.fillRect(cx - 5, cy - 1, 10, 2);
      corners.fillRect(cx - 1, cy - 5, 2, 10);
    }
    obs.push(corners);

    // Title
    obs.push(this.add.text(px + pw / 2, py + 12, 'I N V E N T O R Y', {
      fontSize: '15px', fontFamily: 'monospace', color: '#fbbf24', fontStyle: 'bold',
    }).setOrigin(0.5, 0).setDepth(62));

    // Divider
    const div = this.add.graphics().setDepth(62);
    div.lineStyle(1, 0x3d2a00, 1);
    div.lineBetween(px + 16, py + 38, px + pw - 16, py + 38);
    obs.push(div);

    // Close button
    const closeBtn = this.add.text(px + pw - 10, py + 10, '✕', {
      fontSize: '14px', fontFamily: 'monospace', color: '#6b7280',
    }).setOrigin(1, 0).setDepth(62).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerover', () => closeBtn.setColor('#ef4444'));
    closeBtn.on('pointerout',  () => closeBtn.setColor('#6b7280'));
    closeBtn.on('pointerdown', () => this._closeInventory());
    obs.push(closeBtn);

    // Item grid — show collected items; empty-state message if none
    const ids = GameState.player.inventory;
    if (ids.length === 0) {
      obs.push(this.add.text(px + pw / 2, gridY + slotH / 2, 'Your inventory is empty.', {
        fontSize: '13px', fontFamily: 'monospace', color: '#4b5563',
      }).setOrigin(0.5, 0.5).setDepth(62));
    } else {
      ids.forEach((id, i) => {
        const col = i % NC;
        const row = Math.floor(i / NC);
        const sx  = gridX + col * slotW;
        const sy  = gridY + row * slotH;
        const def = ITEM_DEFS[id];

        const slotG = this.add.graphics().setDepth(62);
        slotG.fillStyle(0x1f1535, 1);
        slotG.fillRoundedRect(sx + 3, sy + 3, slotW - 6, slotH - 6, 5);
        slotG.lineStyle(1, 0x5b3fa8, 1);
        slotG.strokeRoundedRect(sx + 3, sy + 3, slotW - 6, slotH - 6, 5);
        obs.push(slotG);

        const iconG = this.add.graphics().setDepth(63);
        iconG.fillStyle(def.iconColor, 1);
        iconG.fillRoundedRect(sx + slotW / 2 - 16, sy + 10, 32, 28, 4);
        iconG.fillStyle(0xffffff, 0.22);
        iconG.fillRoundedRect(sx + slotW / 2 - 13, sy + 12, 11, 7, 2);
        obs.push(iconG);

        obs.push(this.add.text(sx + slotW / 2, sy + 44, def.name, {
          fontSize: '9px', fontFamily: 'monospace', color: '#c4b5fd',
          wordWrap: { width: slotW - 10 }, align: 'center',
        }).setOrigin(0.5, 0).setDepth(63));
      });
    }

    // Footer
    const n = ids.length;
    obs.push(this.add.text(px + pw / 2, py + ph - 10, `${n} item${n !== 1 ? 's' : ''} collected`, {
      fontSize: '10px', fontFamily: 'monospace', color: '#6b7280',
    }).setOrigin(0.5, 1).setDepth(62));
  }

  _closeInventory() {
    if (!this._inventoryOpen) return;
    this._inventoryOpen = false;
    const gs = this.scene.get('GameScene');
    if (gs) gs.inInventory = false;
    this._inventoryObjects.forEach(o => o.destroy());
    this._inventoryObjects = [];
  }

  refreshInventory() {
    if (!this._inventoryOpen) return;
    this._closeInventory();
    this._openInventory();
  }

  // ── Quest log ─────────────────────────────────────────────────────────────────

  _toggleQuestLog() {
    if (this._questLogOpen) this._closeQuestLog();
    else this._openQuestLog();
  }

  _openQuestLog() {
    if (this._questLogOpen) return;
    this._questLogOpen = true;
    const gs = this.scene.get('GameScene');
    if (gs) gs.inInventory = true;

    const W = this.scale.width;
    const H = this.scale.height;
    const pw = 400, ph = 252;
    const px = (W - pw) / 2;
    const py = HUD_H + (H - HUD_H - ph) / 2;
    const obs = this._questLogObjects;

    // Dim
    const dim = this.add.graphics().setDepth(60);
    dim.fillStyle(0x000000, 0.55);
    dim.fillRect(0, 0, W, H);
    dim.setInteractive(new Phaser.Geom.Rectangle(0, 0, W, H), Phaser.Geom.Rectangle.Contains);
    dim.on('pointerdown', () => this._closeQuestLog());
    obs.push(dim);

    // Panel
    const panel = this.add.graphics().setDepth(61);
    panel.fillStyle(0x0f1a1a, 1);
    panel.fillRoundedRect(px, py, pw, ph, 10);
    panel.lineStyle(2, 0x6ee7b7, 1);
    panel.strokeRoundedRect(px, py, pw, ph, 10);
    panel.lineStyle(1, 0x064e3b, 1);
    panel.strokeRoundedRect(px + 4, py + 4, pw - 8, ph - 8, 7);
    panel.setInteractive(new Phaser.Geom.Rectangle(px, py, pw, ph), Phaser.Geom.Rectangle.Contains);
    obs.push(panel);

    // Teal corner accents
    const corners = this.add.graphics().setDepth(62);
    corners.fillStyle(0x6ee7b7, 1);
    for (const [cx, cy] of [[px, py], [px + pw, py], [px, py + ph], [px + pw, py + ph]]) {
      corners.fillRect(cx - 5, cy - 1, 10, 2);
      corners.fillRect(cx - 1, cy - 5, 2, 10);
    }
    obs.push(corners);

    // Title
    obs.push(this.add.text(px + pw / 2, py + 13, 'Q U E S T  L O G', {
      fontSize: '14px', fontFamily: 'monospace', color: '#6ee7b7', fontStyle: 'bold',
    }).setOrigin(0.5, 0).setDepth(62));

    // Divider under title
    const div1 = this.add.graphics().setDepth(62);
    div1.lineStyle(1, 0x064e3b, 1);
    div1.lineBetween(px + 16, py + 38, px + pw - 16, py + 38);
    obs.push(div1);

    // Close button
    const closeBtn = this.add.text(px + pw - 12, py + 11, '✕', {
      fontSize: '14px', fontFamily: 'monospace', color: '#6b7280',
    }).setOrigin(1, 0).setDepth(62).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerover', () => closeBtn.setColor('#ef4444'));
    closeBtn.on('pointerout',  () => closeBtn.setColor('#6b7280'));
    closeBtn.on('pointerdown', () => this._closeQuestLog());
    obs.push(closeBtn);

    // ── Quest entry ──────────────────────────────────────────────────────────────
    const q = GameState.quests.leave_the_maze;
    const isActive    = q.status === 'active';
    const isCompleted = q.status === 'completed';
    const isStarted   = isActive || isCompleted;

    const statusLabel = isCompleted ? 'Completed' : isActive ? 'Active' : 'Inactive';
    const statusColor = isCompleted ? '#86efac'   : isActive ? '#fbbf24' : '#6b7280';

    obs.push(this.add.text(px + 20, py + 48, 'Leave the Maze', {
      fontSize: '14px', fontFamily: 'monospace', color: '#e2e8f0', fontStyle: 'bold',
    }).setOrigin(0, 0).setDepth(62));

    obs.push(this.add.text(px + pw - 20, py + 50, statusLabel, {
      fontSize: '11px', fontFamily: 'monospace', color: statusColor,
    }).setOrigin(1, 0).setDepth(62));

    // Divider under quest name
    const div2 = this.add.graphics().setDepth(62);
    div2.lineStyle(1, 0x052e1c, 1);
    div2.lineBetween(px + 16, py + 72, px + pw - 16, py + 72);
    obs.push(div2);

    // ── Objectives ───────────────────────────────────────────────────────────────
    const objectives = [
      { label: 'Talk to Zara',        done: isStarted                  },
      { label: 'Find the purple box', done: q.flags.purpleBoxCollected  },
      { label: 'Bring it to Bram',    done: q.flags.bramMet             },
      { label: 'Get the key',         done: q.flags.keyReceived         },
      { label: 'Open the door',       done: q.flags.doorUnlocked        },
    ];

    objectives.forEach((obj, i) => {
      const oy = py + 82 + i * 30;

      // Tick/circle icon
      obs.push(this.add.text(px + 24, oy, obj.done ? '✓' : '○', {
        fontSize: '14px', fontFamily: 'monospace',
        color: obj.done ? '#6ee7b7' : '#374151',
      }).setOrigin(0, 0).setDepth(62));

      // Label
      obs.push(this.add.text(px + 48, oy, obj.label, {
        fontSize: '13px', fontFamily: 'monospace',
        color: obj.done ? '#c4b5fd' : '#4b5563',
        fontStyle: obj.done ? 'normal' : 'normal',
      }).setOrigin(0, 0).setDepth(62));

      // Strike-through line on completed objectives
      if (obj.done) {
        const strike = this.add.graphics().setDepth(62);
        strike.lineStyle(1, 0x6b7280, 0.5);
        // Measure approximate text width (13px mono ≈ 7.8px/char)
        const textW = obj.label.length * 7.8;
        strike.lineBetween(px + 48, oy + 8, px + 48 + textW, oy + 8);
        obs.push(strike);
      }
    });
  }

  _closeQuestLog() {
    if (!this._questLogOpen) return;
    this._questLogOpen = false;
    const gs = this.scene.get('GameScene');
    if (gs) gs.inInventory = false;
    this._questLogObjects.forEach(o => o.destroy());
    this._questLogObjects = [];
  }

  setXP(xp) {
    const level = Math.floor(xp / 500) + 1;
    GameState.player.level = level;
    this._xpLevelText.setText(`LV  ${level}`);
    this._xpValueText.setText(`${xp} / ${level * 500} XP`);
    if (level > this._currentLevel) {
      this._currentLevel = level;
      this._showLevelUp(level);
    }
  }

  _showLevelUp(level) {
    const W = this.scale.width;
    const H = this.scale.height;
    const pw = 300, ph = 100;
    const px = (W - pw) / 2, py = (H - ph) / 2;

    const panel = this.add.graphics().setDepth(85);
    panel.fillStyle(0x1e1b4b, 0.96);
    panel.fillRoundedRect(px, py, pw, ph, 12);
    panel.lineStyle(2, 0xfbbf24, 1);
    panel.strokeRoundedRect(px, py, pw, ph, 12);
    panel.lineStyle(1, 0x4f46e5, 0.5);
    panel.strokeRoundedRect(px + 4, py + 4, pw - 8, ph - 8, 9);

    const t1 = this.add.text(W / 2, py + 28, 'LEVEL  UP!', {
      fontSize: '26px', fontFamily: 'monospace', color: '#fbbf24', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(86);

    const t2 = this.add.text(W / 2, py + 65, `You reached Level ${level}`, {
      fontSize: '13px', fontFamily: 'monospace', color: '#c7d2fe',
    }).setOrigin(0.5).setDepth(86);

    const objs = [panel, t1, t2];
    this.time.delayedCall(1600, () => {
      this.tweens.add({
        targets: objs, alpha: 0, duration: 500,
        onComplete: () => objs.forEach(o => o.destroy()),
      });
    });
  }

  showEscape() {
    const W  = this.scale.width;
    const H  = this.scale.height;
    const xp    = GameState.player.xp;
    const level = GameState.player.level;

    // Dim overlay — absorbs all clicks so the scene freezes
    const dim = this.add.graphics();
    dim.fillStyle(0x000000, 0.78);
    dim.fillRect(0, 0, W, H);
    dim.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, W, H),
      Phaser.Geom.Rectangle.Contains
    );

    const pw = 460, ph = 300;
    const px = W / 2 - pw / 2;
    const py = H / 2 - ph / 2;

    // Panel
    const panel = this.add.graphics();
    panel.fillStyle(0x0f172a, 1);
    panel.fillRoundedRect(px, py, pw, ph, 14);
    panel.lineStyle(3, 0xfbbf24, 1);
    panel.strokeRoundedRect(px, py, pw, ph, 14);
    panel.lineStyle(1, 0x4f46e5, 0.45);
    panel.strokeRoundedRect(px + 4, py + 4, pw - 8, ph - 8, 10);

    // Gold corner accents
    const corners = this.add.graphics();
    corners.fillStyle(0xfbbf24, 1);
    for (const [cx, cy] of [[px, py], [px + pw, py], [px, py + ph], [px + pw, py + ph]]) {
      corners.fillRect(cx - 6, cy - 1, 12, 2);
      corners.fillRect(cx - 1, cy - 6, 2, 12);
    }

    this.add.text(W / 2, py + 52, 'You escaped the maze!', {
      fontSize: '30px', fontFamily: 'monospace',
      color: '#fbbf24', fontStyle: 'bold',
    }).setOrigin(0.5);

    this.add.text(W / 2, py + 104, 'Zara is finally free.', {
      fontSize: '15px', fontFamily: 'monospace', color: '#94a3b8',
    }).setOrigin(0.5);

    // Divider
    const div = this.add.graphics();
    div.lineStyle(1, 0x1e293b, 1);
    div.lineBetween(px + 40, py + 134, px + pw - 40, py + 134);

    this.add.text(W / 2, py + 158, `Level ${level}  ·  ${xp} XP`, {
      fontSize: '18px', fontFamily: 'monospace', color: '#c7d2fe',
    }).setOrigin(0.5);

    const btn = this.add.text(W / 2, py + 230, '[ Play Again ]', {
      fontSize: '22px', fontFamily: 'monospace',
      color: '#86efac', fontStyle: 'bold',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    btn.on('pointerover', () => btn.setColor('#fbbf24'));
    btn.on('pointerout',  () => btn.setColor('#86efac'));
    btn.on('pointerdown', () => {
      this.scene.stop();
      this.scene.get('GameScene').scene.restart();
    });
  }

}

// ─── Boot ─────────────────────────────────────────────────────────────────────

new Phaser.Game({
  type: Phaser.AUTO,
  width:  COLS * TILE,
  height: ROWS * TILE + HUD_H,
  backgroundColor: '#0f0e17',
  scene: [GameScene, UIScene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
});
