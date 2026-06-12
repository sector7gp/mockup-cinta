/**
 * Mockup: Cinta transportadora + Pantalla Tetris invertido
 * Objetos avanzan por 3 carriles → caen al recipiente → suben en la pantalla
 */

const COLS = 9;
const ROWS = 18;
const LANES = 3;
const PIECE_SIZE = 3;

const BLOCK_CELLS = [
  [0,0],[1,0],[2,0],
  [0,1],[1,1],[2,1],
  [0,2],[1,2],[2,2],
];
const PIECE_MAX_DY = 2;

const COLOR_PALETTE = [
  { color: '#e63946', name: 'Rojo' },
  { color: '#457b9d', name: 'Azul' },
  { color: '#2a9d8f', name: 'Verde' },
  { color: '#e9c46a', name: 'Amarillo' },
  { color: '#f4a261', name: 'Naranja' },
  { color: '#9b5de5', name: 'Violeta' },
  { color: '#00bbf9', name: 'Cian' },
];

// --- State ---

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const previewCanvas = document.getElementById('preview');
const previewCtx = previewCanvas.getContext('2d');

let grid = createEmptyGrid();
let beltObjects = [];
let fallingPieces = [];
let crumbleBlocks = [];
let nextColorIndex = randomColorIndex();
let gameState = 'playing'; // playing | crumbling | gameover
let running = false;
let speed = 3;
let linesCleared = 0;
let lastTime = 0;
let beltScroll = 0;

// Layout metrics (computed on resize)
let layout = {};

// --- Grid helpers ---

function createEmptyGrid() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function randomColorIndex() {
  return Math.floor(Math.random() * COLOR_PALETTE.length);
}

function laneToColumn(lane) {
  return lane * PIECE_SIZE;
}

function getBlockCells(col, row) {
  return BLOCK_CELLS.map(([dx, dy]) => [col + dx, row - dy]);
}

function canPlace(col, row) {
  return getBlockCells(col, row).every(([c, r]) =>
    c >= 0 && c < COLS && r >= 0 && r < ROWS && grid[r][c] === null
  );
}

function lockPiece(col, row, color) {
  getBlockCells(col, row).forEach(([c, r]) => {
    grid[r][c] = color;
  });
  checkLines();
  if (isBottomReached()) {
    startCrumble();
  }
}

function isBottomReached() {
  return grid[0].some(cell => cell !== null);
}

function startCrumble() {
  if (gameState !== 'playing') return;
  gameState = 'crumbling';
  running = false;
  beltObjects = [];
  fallingPieces = [];

  const { screenX, cellSize } = layout;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!grid[r][c]) continue;
      crumbleBlocks.push({
        color: grid[r][c],
        x: screenX + c * cellSize,
        y: rowToPixelY(r),
        size: cellSize,
        vx: (Math.random() - 0.5) * 180,
        vy: -60 - Math.random() * 120,
        gravity: 520 + Math.random() * 280,
        rotation: (Math.random() - 0.5) * 0.6,
        rotSpeed: (Math.random() - 0.5) * 10,
        delay: (ROWS - r) * 0.018 + c * 0.008,
        age: 0,
        alpha: 1,
      });
    }
  }

  grid = createEmptyGrid();
  document.getElementById('toggleRun').textContent = '▶ Iniciar cinta';
  document.getElementById('resetGame').hidden = false;
  document.getElementById('statStatus').textContent = 'Derrota';
  document.getElementById('statStatus').classList.add('lost');
}

function resetGame() {
  grid = createEmptyGrid();
  beltObjects = [];
  fallingPieces = [];
  crumbleBlocks = [];
  gameState = 'playing';
  linesCleared = 0;
  nextColorIndex = randomColorIndex();
  running = false;
  document.getElementById('toggleRun').textContent = '▶ Iniciar cinta';
  document.getElementById('resetGame').hidden = true;
  document.getElementById('statStatus').textContent = 'Jugando';
  document.getElementById('statStatus').classList.remove('lost');
  updatePreview();
  updateStats();
}

function checkLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (grid[r].every(cell => cell !== null)) {
      grid.splice(r, 1);
      grid.push(Array(COLS).fill(null));
      cleared++;
    }
  }
  linesCleared += cleared;
}

function findLandingRow(col) {
  for (let row = ROWS - 1; row >= PIECE_MAX_DY; row--) {
    if (!canPlace(col, row)) continue;
    if (row >= ROWS - 1 || !canPlace(col, row + 1)) {
      return row;
    }
  }
  return PIECE_MAX_DY;
}

// --- Belt objects ---

function spawnOnBelt(lane) {
  if (gameState !== 'playing') return;

  const piece = COLOR_PALETTE[nextColorIndex];
  beltObjects.push({
    id: Date.now() + Math.random(),
    lane,
    progress: 0,
    spawnT: 0,
    color: piece.color,
    colorName: piece.name,
    transferring: false,
    transferT: 0,
  });
  nextColorIndex = randomColorIndex();
  updatePreview();

  if (!running) {
    running = true;
    document.getElementById('toggleRun').textContent = '⏸ Pausar cinta';
  }
}

function rowToPixelY(gridRow) {
  return layout.screenY + (ROWS - 1 - gridRow) * layout.cellSize;
}

function transferToScreen(obj) {
  if (obj.transferred) return;
  obj.transferred = true;

  const col = laneToColumn(obj.lane);
  const landingRow = findLandingRow(col);
  const startRow = PIECE_MAX_DY;
  const riseDistance = Math.max(1, landingRow - startRow);

  fallingPieces.push({
    col,
    row: startRow,
    targetRow: landingRow,
    color: obj.color,
    progress: 0,
    flash: true,
    riseDuration: 0.8 + riseDistance * 0.07,
  });
}

// --- Rendering layout ---

function computeLayout() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;

  canvas.width = w * devicePixelRatio;
  canvas.height = h * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);

  const screenW = Math.min(w * 0.36, 300);
  const cellSize = screenW / COLS;
  const screenH = cellSize * ROWS;
  const screenX = (w - screenW) / 2;
  const screenY = h * 0.01;

  // La cinta coincide en ancho con la pantalla arriba (continuidad visual)
  const beltTopLeft = screenX;
  const beltTopRight = screenX + screenW;
  const beltTopY = screenY + screenH + 10;

  // Perspectiva: más ancha abajo, como en el boceto
  const bottomSpread = screenW * 0.38;
  const beltBottomLeft = screenX - bottomSpread;
  const beltBottomRight = screenX + screenW + bottomSpread;
  const beltBottomY = h - 95;

  layout = {
    w, h,
    screenX, screenY, screenW, screenH,
    cellSize,
    beltTopY, beltBottomY,
    beltHeight: beltBottomY - beltTopY,
    beltTopLeft, beltTopRight,
    beltBottomLeft, beltBottomRight,
    containerY: beltTopY + 4,
    containerX: screenX,
    containerW: screenW,
    nextObjectX: w / 2,
    nextObjectY: beltBottomY + 40,
  };
}

function getBeltEdges(progress) {
  const { beltTopLeft, beltTopRight, beltBottomLeft, beltBottomRight } = layout;
  const t = Math.max(0, Math.min(1, progress));
  return {
    left: beltBottomLeft + (beltTopLeft - beltBottomLeft) * t,
    right: beltBottomRight + (beltTopRight - beltBottomRight) * t,
  };
}

function getBeltPosition(lane, progress) {
  const { beltTopY, beltBottomY } = layout;
  const t = Math.max(0, Math.min(1, progress));

  const y = beltBottomY - (beltBottomY - beltTopY) * t;
  const edges = getBeltEdges(t);
  const laneFrac = (lane + 0.5) / LANES;
  const x = edges.left + (edges.right - edges.left) * laneFrac;

  const scale = 0.7 + t * 0.45;
  return { x, y, t, scale, edges };
}

function drawScreen() {
  const { screenX, screenY, screenW, screenH, cellSize, beltTopLeft, beltTopRight, beltTopY } = layout;

  // Screen bezel (48" reference label)
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(screenX - 12, screenY - 12, screenW + 24, screenH + 24);

  ctx.strokeStyle = '#2a3545';
  ctx.lineWidth = 3;
  ctx.strokeRect(screenX - 12, screenY - 12, screenW + 24, screenH + 24);

  // Glow
  ctx.shadowColor = 'rgba(0, 212, 170, 0.3)';
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#080c10';
  ctx.fillRect(screenX, screenY, screenW, screenH);
  ctx.shadowBlur = 0;

  // Grid background
  ctx.fillStyle = '#0a1018';
  ctx.fillRect(screenX, screenY, screenW, screenH);

  // Grid lines (alineadas con las celdas)
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let c = 0; c <= COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(screenX + c * cellSize, screenY);
    ctx.lineTo(screenX + c * cellSize, screenY + screenH);
    ctx.stroke();
  }
  for (let r = 0; r <= ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(screenX, screenY + r * cellSize);
    ctx.lineTo(screenX + screenW, screenY + r * cellSize);
    ctx.stroke();
  }

  // Locked blocks
  if (gameState === 'playing') {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c]) {
          drawBlock(screenX + c * cellSize, rowToPixelY(r), cellSize, grid[r][c], 0.9);
        }
      }
    }
  }

  // Piezas subiendo en pantalla
  fallingPieces.forEach(p => {
    const displayRow = p.row + (p.targetRow - p.row) * easeOut(p.progress);
    const alpha = p.flash
      ? 0.5 + Math.sin(p.progress * Math.PI * 3) * 0.25 + p.progress * 0.5
      : 1;

    if (p.flash && p.progress < 0.35) {
      ctx.fillStyle = `rgba(0, 212, 170, ${(0.35 - p.progress) * 0.5})`;
      ctx.fillRect(
        screenX + p.col * cellSize - 2,
        rowToPixelY(PIECE_MAX_DY) - 4,
        PIECE_SIZE * cellSize + 4,
        PIECE_SIZE * cellSize + 8
      );
    }

    getBlockCells(p.col, displayRow).forEach(([c, r]) => {
      if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
        drawBlock(screenX + c * cellSize, rowToPixelY(r), cellSize, p.color, Math.min(1, alpha));
      }
    });

    if (p.progress > 0.3) p.flash = false;
  });

  // Bloques desmoronándose (sobre la pantalla)
  crumbleBlocks.forEach(b => {
    if (b.age < b.delay) return;
    ctx.save();
    ctx.globalAlpha = b.alpha;
    ctx.translate(b.x + b.size / 2, b.y + b.size / 2);
    ctx.rotate(b.rotation);
    drawBlock(-b.size / 2, -b.size / 2, b.size, b.color, 1);
    ctx.restore();
  });

  // Borde inferior de peligro
  if (gameState === 'playing') {
    const dangerAlpha = grid[0].some(Boolean) ? 0.55 : 0.15;
    ctx.fillStyle = `rgba(230, 57, 70, ${dangerAlpha})`;
    ctx.fillRect(screenX, screenY + screenH - cellSize, screenW, cellSize);
  }

  if (gameState === 'crumbling') {
    ctx.fillStyle = '#e63946';
    ctx.font = 'bold 22px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('¡DERROTA!', screenX + screenW / 2, screenY + 36);
  }

  if (gameState === 'gameover') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(screenX, screenY, screenW, screenH);
    ctx.fillStyle = '#e63946';
    ctx.font = 'bold 22px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('¡DERROTA!', screenX + screenW / 2, screenY + screenH / 2 - 10);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '12px system-ui';
    ctx.fillText('Una columna llegó al borde inferior', screenX + screenW / 2, screenY + screenH / 2 + 16);
    ctx.fillText('Pulsa Reiniciar o tecla R', screenX + screenW / 2, screenY + screenH / 2 + 36);
  }

  // Continuidad pantalla → cinta (líneas de unión)
  ctx.strokeStyle = 'rgba(0, 212, 170, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(beltTopLeft, beltTopY);
  ctx.lineTo(beltTopLeft, screenY + screenH + 12);
  ctx.moveTo(beltTopRight, beltTopY);
  ctx.lineTo(beltTopRight, screenY + screenH + 12);
  ctx.stroke();

  // Label
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.font = '11px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('PANTALLA 48"', screenX + screenW / 2, screenY - 18);
}

function drawBlock(x, y, size, color, alpha) {
  const pad = 2;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x + pad, y + pad, size - pad * 2, size - pad * 2);

  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(x + pad, y + pad, size - pad * 2, (size - pad * 2) * 0.3);

  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + pad, y + pad, size - pad * 2, size - pad * 2);
  ctx.globalAlpha = 1;
}

function drawBelt() {
  const {
    beltTopLeft, beltTopRight, beltBottomLeft, beltBottomRight,
    beltTopY, beltBottomY, w,
    containerX, containerY, containerW,
  } = layout;

  // Side rails — siguen los bordes del trapecio
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#4a5a72';
  ctx.beginPath();
  ctx.moveTo(beltTopLeft, beltTopY);
  ctx.lineTo(beltBottomLeft, beltBottomY);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(beltTopRight, beltTopY);
  ctx.lineTo(beltBottomRight, beltBottomY);
  ctx.stroke();

  // Belt surface — ancho superior = pantalla
  ctx.beginPath();
  ctx.moveTo(beltBottomLeft, beltBottomY);
  ctx.lineTo(beltBottomRight, beltBottomY);
  ctx.lineTo(beltTopRight, beltTopY);
  ctx.lineTo(beltTopLeft, beltTopY);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, beltTopY, 0, beltBottomY);
  grad.addColorStop(0, '#2a3848');
  grad.addColorStop(0.5, '#1e2a3a');
  grad.addColorStop(1, '#162030');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#5a7090';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Animated belt texture (scrolls when running)
  ctx.save();
  ctx.clip();
  const stripeSpacing = 32;
  const scrollOffset = beltScroll % stripeSpacing;
  const steps = 18;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const y = beltBottomY - (beltBottomY - beltTopY) * t + scrollOffset * (1 - t);
    if (y < beltTopY - stripeSpacing || y > beltBottomY + stripeSpacing) continue;
    const edges = getBeltEdges(t);
    ctx.strokeStyle = running ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(edges.left, y);
    ctx.lineTo(edges.right, y);
    ctx.stroke();
  }
  ctx.restore();

  // Cross rollers at bottom (entrada)
  for (let i = 0; i < 6; i++) {
    const rx = beltBottomLeft + (beltBottomRight - beltBottomLeft) * (0.08 + i * 0.168);
    ctx.fillStyle = '#3a4a60';
    ctx.beginPath();
    ctx.ellipse(rx, beltBottomY + 6, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lane labels at bottom
  for (let lane = 0; lane < LANES; lane++) {
    const entry = getBeltPosition(lane, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = 'bold 11px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(`CARRIL ${lane + 1}`, entry.x, beltBottomY + 22);
  }

  // Lane dividers
  for (let i = 1; i < LANES; i++) {
    const frac = i / LANES;
    const topX = beltTopLeft + (beltTopRight - beltTopLeft) * frac;
    const botX = beltBottomLeft + (beltBottomRight - beltBottomLeft) * frac;

    ctx.setLineDash([12, 8]);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(topX, beltTopY);
    ctx.lineTo(botX, beltBottomY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Direction arrows along belt (lado derecho)
  ctx.fillStyle = running ? 'rgba(0,212,170,0.7)' : 'rgba(255,255,255,0.25)';
  ctx.font = 'bold 16px system-ui';
  for (let i = 0; i < 5; i++) {
    const arrowT = 0.06 + i * 0.19;
    const pos = getBeltPosition(1, arrowT);
    ctx.textAlign = 'left';
    ctx.fillText('▲', pos.edges.right + 10, pos.y + 5);
  }

  // Recipiente — mismo ancho que la pantalla/cinta arriba
  ctx.fillStyle = '#1a2838';
  ctx.fillRect(containerX, containerY - 24, containerW, 28);
  ctx.strokeStyle = '#00d4aa';
  ctx.lineWidth = 3;
  ctx.strokeRect(containerX, containerY - 24, containerW, 28);

  ctx.fillStyle = 'rgba(0,212,170,0.85)';
  ctx.font = 'bold 10px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('RECIPIENTE', containerX + containerW / 2, containerY - 30);

  // Funnel hacia pantalla
  ctx.fillStyle = 'rgba(0,212,170,0.12)';
  ctx.beginPath();
  ctx.moveTo(containerX, containerY - 24);
  ctx.lineTo(containerX + containerW, containerY - 24);
  ctx.lineTo(containerX + containerW * 0.78, containerY - 46);
  ctx.lineTo(containerX + containerW * 0.22, containerY - 46);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,212,170,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Label
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = 'bold 13px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('CINTA TRANSPORTADORA', w / 2, beltBottomY + 52);

  beltObjects.forEach(obj => drawBeltObject(obj));
}

function drawBeltObject(obj) {
  let x, y, scale;

  if (obj.spawnT < 1) {
    const start = { x: layout.nextObjectX, y: layout.nextObjectY - 10 };
    const end = getBeltPosition(obj.lane, 0);
    const eased = easeOut(obj.spawnT);
    x = start.x + (end.x - start.x) * eased;
    y = start.y + (end.y - start.y) * eased;
    scale = 0.6 + eased * 0.4;
  } else if (obj.transferring) {
    const pos = getBeltPosition(obj.lane, 1);
    x = pos.x;
    y = pos.y - obj.transferT * 55;
    scale = pos.scale;
  } else {
    const pos = getBeltPosition(obj.lane, obj.progress);
    x = pos.x;
    y = pos.y;
    scale = pos.scale;

    // Motion trail
    if (running && obj.progress > 0.02) {
      const trail = getBeltPosition(obj.lane, Math.max(0, obj.progress - 0.06));
      ctx.fillStyle = `rgba(0,212,170,${0.15 * (1 - obj.progress)})`;
      ctx.beginPath();
      ctx.ellipse(trail.x, trail.y, 18 * trail.scale, 8 * trail.scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const cellSize = 11 * scale;
  drawPhysicalBlock(x, y, obj.color, cellSize, obj.transferring ? 1 - obj.transferT * 0.7 : 1);

  if (obj.transferring && obj.transferT > 0.4) {
    ctx.fillStyle = `rgba(0, 212, 170, ${(obj.transferT - 0.4) * 0.8})`;
    ctx.beginPath();
    ctx.arc(x, layout.containerY - 10, 15 + obj.transferT * 35, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPhysicalBlock(cx, cy, color, cellSize, alpha) {
  const gridPx = PIECE_SIZE * cellSize;
  const offsetX = cx - gridPx / 2;
  const offsetY = cy - gridPx / 2;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.strokeRect(offsetX, offsetY, gridPx, gridPx);

  BLOCK_CELLS.forEach(([dx, dy]) => {
    const px = offsetX + dx * cellSize;
    const py = offsetY + dy * cellSize;
    const s = cellSize - 2;

    ctx.fillStyle = color;
    ctx.fillRect(px + 1, py + 1, s, s);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(px + 1, py + 1, s, s * 0.28);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 1, py + 1, s, s);
    ctx.fillStyle = shadeColor(color, -30);
    ctx.fillRect(px + s - 1, py + 1, 3, s);
    ctx.fillRect(px + 1, py + s - 1, s, 3);
  });

  ctx.restore();
}

function shadeColor(hex, amount) {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amount));
  return `rgb(${r},${g},${b})`;
}

function drawNextObjectArea() {
  const { nextObjectX, nextObjectY } = layout;

  // Platform where user places piece
  ctx.fillStyle = '#1a2434';
  ctx.fillRect(nextObjectX - 70, nextObjectY - 35, 140, 70);
  ctx.strokeStyle = 'rgba(0,212,170,0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(nextObjectX - 70, nextObjectY - 35, 140, 70);
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(0,212,170,0.7)';
  ctx.font = 'bold 10px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('PRÓXIMO OBJETO A PONER EN LA CINTA', nextObjectX, nextObjectY + 50);

  // Draw preview piece (3×3)
  const piece = COLOR_PALETTE[nextColorIndex];
  const ps = 14;
  const gridPx = PIECE_SIZE * ps;
  const offsetX = nextObjectX - gridPx / 2;
  const offsetY = nextObjectY - gridPx / 2;

  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.strokeRect(offsetX, offsetY, gridPx, gridPx);

  BLOCK_CELLS.forEach(([cx, cy]) => {
    drawBlock(offsetX + cx * ps, offsetY + cy * ps, ps, piece.color, 1);
  });

  // Connection lines to belt lanes
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let lane = 0; lane < LANES; lane++) {
    const entry = getBeltPosition(lane, 0);
    ctx.beginPath();
    ctx.moveTo(nextObjectX, nextObjectY - 35);
    ctx.lineTo(entry.x, entry.y + 10);
    ctx.stroke();
  }
}

function easeOut(t) {
  return 1 - Math.pow(1 - t, 3);
}

function updatePreview() {
  previewCtx.clearRect(0, 0, 120, 120);
  const piece = COLOR_PALETTE[nextColorIndex];
  const ps = 36;
  const gridPx = PIECE_SIZE * ps;
  const offsetX = (120 - gridPx) / 2;
  const offsetY = (120 - gridPx) / 2;

  previewCtx.strokeStyle = 'rgba(255,255,255,0.12)';
  previewCtx.strokeRect(offsetX, offsetY, gridPx, gridPx);

  BLOCK_CELLS.forEach(([cx, cy]) => {
    previewCtx.fillStyle = piece.color;
    previewCtx.fillRect(offsetX + cx * ps + 1, offsetY + cy * ps + 1, ps - 2, ps - 2);
  });

  document.getElementById('pieceName').textContent = `Bloque 3×3 — ${piece.name}`;
}

function updateStats() {
  document.getElementById('statBelt').textContent = beltObjects.length;
  document.getElementById('statScreen').textContent = grid.flat().filter(Boolean).length;
  document.getElementById('statLines').textContent = linesCleared;
}

// --- Game loop ---

function updateCrumble(dt) {
  let active = 0;

  crumbleBlocks.forEach(b => {
    b.age += dt;
    if (b.age < b.delay) {
      active++;
      return;
    }

    b.vy += b.gravity * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.rotation += b.rotSpeed * dt;
    b.vx *= 0.99;

    if (b.y > layout.h + 80) {
      b.alpha -= dt * 2;
    }
    if (b.alpha > 0) active++;
  });

  crumbleBlocks = crumbleBlocks.filter(b => b.alpha > 0);

  if (active === 0) {
    gameState = 'gameover';
  }
}

function update(dt) {
  if (gameState === 'crumbling') {
    updateCrumble(dt);
    updateStats();
    return;
  }

  if (gameState !== 'playing') {
    updateStats();
    return;
  }

  if (running) {
    beltScroll += dt * speed * 60;
  }

  beltObjects.forEach(obj => {
    if (obj.spawnT < 1) {
      obj.spawnT = Math.min(1, obj.spawnT + dt * 2.5);
      return;
    }

    if (obj.transferring) {
      obj.transferT += dt * 1.8;
      if (obj.transferT >= 1) {
        obj.done = true;
      }
      return;
    }

    if (running) {
      obj.progress += dt * 0.075 * speed;
    } else if (obj.progress >= 0.85) {
      obj.progress = Math.min(1, obj.progress + dt * 0.2);
    }

    if (obj.progress >= 1) {
      obj.progress = 1;
      obj.transferring = true;
      obj.transferT = 0;
      transferToScreen(obj);
    }
  });

  beltObjects = beltObjects.filter(o => !o.done);

  fallingPieces.forEach(p => {
    const duration = p.riseDuration || 1.5;
    p.progress += dt / duration;
    if (p.progress >= 1) {
      p.progress = 1;
      p.done = true;
      if (canPlace(p.col, p.targetRow)) {
        lockPiece(p.col, p.targetRow, p.color);
      }
    }
  });

  fallingPieces = fallingPieces.filter(p => !p.done);
  updateStats();
}

function render() {
  ctx.clearRect(0, 0, layout.w, layout.h);
  drawBelt();
  drawNextObjectArea();
  drawScreen();
}

function loop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  render();
  requestAnimationFrame(loop);
}

// --- Events ---

document.querySelectorAll('.lane-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    spawnOnBelt(parseInt(btn.dataset.lane, 10));
  });
});

document.getElementById('nextPiece').addEventListener('click', () => {
  if (gameState !== 'playing') return;
  nextColorIndex = randomColorIndex();
  updatePreview();
});

document.getElementById('resetGame').addEventListener('click', resetGame);

document.getElementById('toggleRun').addEventListener('click', (e) => {
  if (gameState !== 'playing') return;
  running = !running;
  e.target.textContent = running ? '⏸ Pausar cinta' : '▶ Iniciar cinta';
});

document.getElementById('speed').addEventListener('input', (e) => {
  speed = parseInt(e.target.value, 10);
});

window.addEventListener('resize', () => {
  computeLayout();
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'r' || e.key === 'R') {
    resetGame();
    return;
  }
  if (gameState !== 'playing') return;

  if (e.key === ' ') {
    e.preventDefault();
    running = !running;
    document.getElementById('toggleRun').textContent = running ? '⏸ Pausar cinta' : '▶ Iniciar cinta';
  }
  if (e.key === '1') spawnOnBelt(0);
  if (e.key === '2') spawnOnBelt(1);
  if (e.key === '3') spawnOnBelt(2);
});

// Init
computeLayout();
updatePreview();
updateStats();
requestAnimationFrame(loop);
