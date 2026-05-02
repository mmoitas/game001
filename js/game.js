// ─── Constants ────────────────────────────────────────────────────────────────

const TILE   = 48;
const COLS   = 20;
const ROWS   = 15;
const HUD_H  = 56;  // pixels reserved at top for the HUD bar

// 0 = floor, 1 = wall
const MAP = [
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
  [1,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,1,1,0,0,1,0,1,1,1,0,1,0,1,1,1,0,0,1],
  [1,0,1,0,0,0,0,0,0,0,1,0,1,0,0,0,1,0,0,1],
  [1,0,1,0,1,1,1,1,0,0,1,0,1,1,1,0,1,0,0,1],
  [1,0,0,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,1],
  [1,0,1,1,1,0,0,1,1,1,0,1,0,0,1,1,1,0,0,1],
  [1,0,0,0,1,0,0,0,0,1,0,1,0,0,0,0,0,0,0,1],
  [1,1,1,0,1,0,1,0,0,1,0,1,1,1,0,1,1,1,0,1],
  [1,0,0,0,1,0,1,0,0,0,0,0,0,1,0,0,0,1,0,1],
  [1,0,1,1,1,0,1,1,1,0,1,1,0,1,1,1,0,1,0,1],
  [1,0,0,0,0,0,0,0,1,0,0,1,0,0,0,1,0,0,0,1],
  [1,0,1,0,1,1,1,0,1,1,0,1,1,1,0,1,1,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
];

const ITEMS = [
  { col: 3,  row: 1  }, { col: 9,  row: 1  }, { col: 17, row: 1  },
  { col: 1,  row: 5  }, { col: 11, row: 5  }, { col: 18, row: 5  },
  { col: 7,  row: 9  }, { col: 15, row: 9  },
  { col: 3,  row: 13 }, { col: 13, row: 13 },
];

const EXIT  = { col: 18, row: 13 };
const START = { col: 1,  row: 1  };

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
    this.collected  = 0;
    this.playerCol  = START.col;
    this.playerRow  = START.row;
    this.moving     = false;
    this.won        = false;

    this._buildTextures();
    this._buildMap();
    this._buildItems();
    this._buildExit();
    this._buildPlayer();
    this._buildInput();

    this.scene.launch('UIScene');
    this.time.delayedCall(10, () => {
      const ui = this.scene.get('UIScene');
      if (ui) ui.setStats(0, ITEMS.length);
    });
  }

  // ── Texture generation ──────────────────────────────────────────────────────

  _buildTextures() {
    const keys = ['floor', 'wall', 'player', 'item', 'exit_locked', 'exit_unlocked'];
    keys.forEach(k => { if (this.textures.exists(k)) this.textures.remove(k); });

    const g = this.add.graphics();
    const T = TILE;

    // Floor – warm sandstone with subtle bevels
    g.fillStyle(0xd4a96a); g.fillRect(0, 0, T, T);
    g.fillStyle(0xc49050); g.fillRect(0, 0, T, 2); g.fillRect(0, 0, 2, T);
    g.fillStyle(0xe8c080); g.fillRect(T - 2, 0, 2, T); g.fillRect(0, T - 2, T, 2);
    g.generateTexture('floor', T, T); g.clear();

    // Wall – stone bricks
    g.fillStyle(0x4e5566); g.fillRect(0, 0, T, T);
    g.fillStyle(0x3a3f4d);
    // mortar lines
    g.fillRect(0, T / 3, T, 2); g.fillRect(0, 2 * T / 3, T, 2);
    // brick joints row 1 (offset)
    g.fillRect(T / 4, 0, 2, T / 3); g.fillRect(3 * T / 4, 0, 2, T / 3);
    // brick joints row 2
    g.fillRect(0, T / 3 + 2, 2, T / 3 - 2); g.fillRect(T / 2, T / 3 + 2, 2, T / 3 - 2);
    // brick joints row 3
    g.fillRect(T / 4, 2 * T / 3 + 2, 2, T / 3 - 2); g.fillRect(3 * T / 4, 2 * T / 3 + 2, 2, T / 3 - 2);
    // top-left highlight
    g.fillStyle(0x6a7080); g.fillRect(0, 0, T, 1); g.fillRect(0, 0, 1, T);
    g.generateTexture('wall', T, T); g.clear();

    // Player – rounded adventurer with face
    g.fillStyle(0x1d4ed8); g.fillRoundedRect(5, 5, T - 10, T - 10, 8);
    g.fillStyle(0x3b82f6); g.fillRoundedRect(7, 7, T - 14, T - 14, 7);
    g.fillStyle(0xfde68a); g.fillCircle(T / 2, T / 2 + 2, 10); // face
    g.fillStyle(0x92400e); g.fillRect(T / 2 - 9, T / 2 - 9, 18, 5); // hair
    g.fillStyle(0x1e3a8a); g.fillCircle(T / 2 - 4, T / 2 + 1, 2); g.fillCircle(T / 2 + 4, T / 2 + 1, 2); // eyes
    g.fillStyle(0xef4444); g.fillRect(T / 2 - 3, T / 2 + 6, 6, 2); // mouth
    g.generateTexture('player', T, T); g.clear();

    // Treasure chest
    g.fillStyle(0x78350f); g.fillRect(8, 22, T - 16, T - 25); // body
    g.fillStyle(0x92400e); g.fillRect(8, 12, T - 16, 12);      // lid
    g.fillStyle(0xfbbf24); g.fillRect(6, 21, T - 12, 4);       // gold band
    g.fillStyle(0xf59e0b); g.fillRoundedRect(T / 2 - 4, 14, 8, 7, 2); // latch
    g.fillStyle(0xfcd34d); g.fillRect(10, 13, T - 20, 3);      // lid highlight
    g.generateTexture('item', T, T); g.clear();

    // Exit – locked (red door)
    g.fillStyle(0x991b1b); g.fillRect(10, 3, T - 20, T - 7);
    g.fillStyle(0x7f1d1d); g.fillRect(10, 3, T - 20, 7);
    g.fillStyle(0xfca5a5); g.fillRect(13, 13, 8, 10); g.fillRect(27, 13, 8, 10);
    g.fillStyle(0xef4444); g.fillCircle(T - 14, T / 2 + 4, 3);
    g.fillStyle(0xfef2f2); g.fillRect(T / 2 - 3, T / 2 + 2, 6, 6); // lock body
    g.fillStyle(0x991b1b); g.strokeCircle(T / 2, T / 2, 4);
    g.generateTexture('exit_locked', T, T); g.clear();

    // Exit – unlocked (green door)
    g.fillStyle(0x15803d); g.fillRect(10, 3, T - 20, T - 7);
    g.fillStyle(0x14532d); g.fillRect(10, 3, T - 20, 7);
    g.fillStyle(0x86efac); g.fillRect(13, 13, 8, 10); g.fillRect(27, 13, 8, 10);
    g.fillStyle(0x22c55e); g.fillCircle(T - 14, T / 2 + 4, 3);
    g.fillStyle(0xbbf7d0); // checkmark
    g.fillTriangle(T / 2 - 5, T / 2 + 4, T / 2, T / 2 + 10, T / 2 + 7, T / 2 - 2);
    g.generateTexture('exit_unlocked', T, T); g.clear();

    g.destroy();
  }

  // ── Map ─────────────────────────────────────────────────────────────────────

  _buildMap() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const { x, y } = px(c, r);
        this.add.image(x, y, MAP[r][c] === 1 ? 'wall' : 'floor').setDepth(0);
      }
    }
  }

  // ── Items ───────────────────────────────────────────────────────────────────

  _buildItems() {
    this.itemSprites = ITEMS.map(({ col, row }) => {
      const { x, y } = px(col, row);
      const img = this.add.image(x, y, 'item').setDepth(2);
      img.gridCol = col;
      img.gridRow = row;
      img.alive   = true;
      this.tweens.add({
        targets: img, y: y - 5,
        duration: 800 + Math.random() * 400,
        yoyo: true, repeat: -1,
        ease: 'Sine.easeInOut',
        delay: Math.random() * 600,
      });
      return img;
    });
  }

  // ── Exit ────────────────────────────────────────────────────────────────────

  _buildExit() {
    const { x, y } = px(EXIT.col, EXIT.row);
    this.exitSprite = this.add.image(x, y, 'exit_locked').setDepth(2);
    // gentle pulse on locked exit
    this.exitTween = this.tweens.add({
      targets: this.exitSprite, scaleX: 0.95, scaleY: 0.95,
      duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });
  }

  // ── Player ──────────────────────────────────────────────────────────────────

  _buildPlayer() {
    const { x, y } = px(this.playerCol, this.playerRow);
    this.player = this.add.image(x, y, 'player').setDepth(10);
  }

  // ── Input ───────────────────────────────────────────────────────────────────

  _buildInput() {
    const DIR_MAP = {
      ArrowUp: [0, -1], KeyW: [0, -1],
      ArrowDown: [0, 1], KeyS: [0, 1],
      ArrowLeft: [-1, 0], KeyA: [-1, 0],
      ArrowRight: [1, 0], KeyD: [1, 0],
    };
    this.input.keyboard.on('keydown', (e) => {
      if (this.moving || this.won) return;
      const dir = DIR_MAP[e.code];
      if (dir) this._tryMove(dir[0], dir[1]);
    });
  }

  _tryMove(dc, dr) {
    const nc = this.playerCol + dc;
    const nr = this.playerRow + dr;
    if (isWall(nc, nr)) {
      // wall bump feedback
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
      duration: 110,
      ease: 'Quad.easeOut',
      onComplete: () => { this.moving = false; this._checkCell(); },
    });
  }

  // ── Cell logic ──────────────────────────────────────────────────────────────

  _checkCell() {
    this.itemSprites.forEach(item => {
      if (item.alive && item.gridCol === this.playerCol && item.gridRow === this.playerRow) {
        this._collectItem(item);
      }
    });

    if (this.playerCol === EXIT.col && this.playerRow === EXIT.row) {
      if (this.collected >= ITEMS.length) this._winGame();
    }
  }

  _collectItem(item) {
    item.alive = false;
    this.tweens.killTweensOf(item);
    this.tweens.add({
      targets: item,
      scaleX: 0, scaleY: 0,
      y: item.y - 24,
      alpha: 0,
      duration: 280,
      ease: 'Back.easeIn',
      onComplete: () => item.setVisible(false),
    });

    // Sparkle burst
    const { x } = px(item.gridCol, item.gridRow);
    const y = item.y;
    for (let i = 0; i < 6; i++) {
      const spark = this.add.graphics().setDepth(15);
      spark.fillStyle(0xfbbf24);
      spark.fillCircle(0, 0, 3);
      spark.x = x; spark.y = y;
      const angle = (i / 6) * Math.PI * 2;
      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * 30,
        y: y + Math.sin(angle) * 30,
        alpha: 0, scaleX: 0, scaleY: 0,
        duration: 350,
        onComplete: () => spark.destroy(),
      });
    }

    this.collected++;
    const ui = this.scene.get('UIScene');
    if (ui) ui.setStats(this.collected, ITEMS.length);

    if (this.collected >= ITEMS.length) {
      this.tweens.killTweensOf(this.exitSprite);
      this.exitSprite.setTexture('exit_unlocked').setScale(1);
      this.tweens.add({
        targets: this.exitSprite, scaleX: 1.15, scaleY: 1.15,
        duration: 300, yoyo: true, ease: 'Back.easeOut',
      });
      if (ui) ui.showHint('All treasures found!  Reach the exit!');
    }
  }

  _winGame() {
    this.won = true;
    const ui = this.scene.get('UIScene');
    if (ui) ui.showWin();
  }
}

// ─── UIScene ──────────────────────────────────────────────────────────────────

class UIScene extends Phaser.Scene {
  constructor() { super({ key: 'UIScene' }); }

  create() {
    const W = this.scale.width;

    // HUD background
    const bar = this.add.graphics();
    bar.fillStyle(0x12111e, 1);
    bar.fillRect(0, 0, W, HUD_H);
    bar.lineStyle(2, 0x4f46e5, 1);
    bar.strokeRect(0, HUD_H - 2, W, 2);

    this.add.text(16, HUD_H / 2, 'TREASURE HUNT', {
      fontSize: '20px', fontFamily: 'monospace',
      color: '#fbbf24', fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    this.countText = this.add.text(W - 16, HUD_H / 2, 'Chests: 0 / ' + ITEMS.length, {
      fontSize: '17px', fontFamily: 'monospace',
      color: '#a5f3fc',
    }).setOrigin(1, 0.5);

    this.hintText = this.add.text(W / 2, HUD_H / 2, 'Collect all chests, then reach the exit  |  Arrow keys / WASD', {
      fontSize: '11px', fontFamily: 'monospace',
      color: '#6b7280',
    }).setOrigin(0.5, 0.5);
  }

  setStats(collected, total) {
    if (!this.countText) return;
    this.countText.setText('Chests: ' + collected + ' / ' + total);
    if (collected >= total) this.countText.setColor('#fbbf24');
  }

  showHint(msg) {
    if (this.hintText) this.hintText.setText(msg).setColor('#86efac');
  }

  showWin() {
    const W = this.scale.width;
    const H = this.scale.height;

    // dim
    const dim = this.add.graphics();
    dim.fillStyle(0x000000, 0.7);
    dim.fillRect(0, 0, W, H);

    // panel
    const pw = 420, ph = 260;
    const px0 = W / 2 - pw / 2, py0 = H / 2 - ph / 2;
    const panel = this.add.graphics();
    panel.fillStyle(0x1e1b4b, 1);
    panel.fillRoundedRect(px0, py0, pw, ph, 14);
    panel.lineStyle(3, 0xfbbf24, 1);
    panel.strokeRoundedRect(px0, py0, pw, ph, 14);

    this.add.text(W / 2, H / 2 - 80, 'YOU WIN!', {
      fontSize: '40px', fontFamily: 'monospace',
      color: '#fbbf24', fontStyle: 'bold',
    }).setOrigin(0.5);

    this.add.text(W / 2, H / 2 - 20, 'All treasures collected!', {
      fontSize: '18px', fontFamily: 'monospace',
      color: '#c7d2fe',
    }).setOrigin(0.5);

    const btn = this.add.text(W / 2, H / 2 + 50, '[ Play Again ]', {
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
