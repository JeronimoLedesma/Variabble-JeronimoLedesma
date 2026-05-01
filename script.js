const GAME_STATES = {
  MENU: "MENU",
  AIMING: "AIMING",
  SHOOTING: "SHOOTING",
  BOMB_AFTERMATH: "BOMB_AFTERMATH",
  WIN: "WIN",
  LOSE: "LOSE",
};

const PEG_TYPES = {
  BLUE: "blue",
  ORANGE: "orange",
  PURPLE: "purple",
};

const PEG_CONFIG = {
  [PEG_TYPES.BLUE]: { color: "#38bdf8", points: 10, amount: 26 },
  [PEG_TYPES.ORANGE]: { color: "#fb923c", points: 100, amount: 15 },
  [PEG_TYPES.PURPLE]: { color: "#a855f7", points: 500, amount: 1 },
};

const PEG_RADIUS = 10;
const BALL_SPEED = 420;
const GRAVITY = 950;
const WALL_BOUNCE = 0.82;
const LIGHT_BOUNCE = 0.94;
const HEAVY_BOUNCE = 0.58;
const PEG_ACTIVE_LIFETIME = 5;
const BUCKET_WIDTH = 88;
const BUCKET_HEIGHT = 14;
const BUCKET_SPEED = 170;
const STARTING_BALL_COUNT = 10;
const GLASS_MAX_PEG_BOUNCES = 5;
const BOMB_MAX_PEG_BOUNCES = 3;
const BOMB_EXPLOSION_RADIUS = 52;
const BOMB_WAVE_EXPAND_DURATION = 0.38;
const BOMB_ROUND_END_DELAY = 1;

const BALL_TYPES = {
  BASIC: "basic",
  SMALL: "small",
  LARGE: "large",
  MAGIC: "magic",
  GLASS: "glass",
  FIRE: "fire",
  BOMB: "bomb",
  LIGHT: "light",
  HEAVY: "heavy",
};

const BALL_TYPE_CONFIG = {
  [BALL_TYPES.BASIC]: { radius: 8, label: "Basica" },
  [BALL_TYPES.SMALL]: { radius: 6, label: "Pequena" },
  [BALL_TYPES.LARGE]: { radius: 11, label: "Grande" },
  [BALL_TYPES.MAGIC]: { radius: 8, label: "Magica" },
  [BALL_TYPES.GLASS]: { radius: 8, label: "Vidrio" },
  [BALL_TYPES.FIRE]: { radius: 8, label: "Fuego" },
  [BALL_TYPES.BOMB]: { radius: 8, label: "Bomba" },
  [BALL_TYPES.LIGHT]: { radius: 8, label: "Ligera", restitution: LIGHT_BOUNCE },
  [BALL_TYPES.HEAVY]: { radius: 9, label: "Pesada", restitution: HEAVY_BOUNCE },
};

const game = {
  state: GAME_STATES.MENU,
  currentLevel: null,
  score: 0,
  roundScore: 0,
  ballsLeft: STARTING_BALL_COUNT,
  ballQueue: [],
  pegs: [],
  ball: null,
  bucket: null,
  bombFX: null,
  orangePegsLeft: PEG_CONFIG[PEG_TYPES.ORANGE].amount,
  aim: {
    isHolding: false,
    pointerX: 0,
    pointerY: 0,
  },
  lastTime: 0,
};

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const startMenu = document.getElementById("start-menu");
const playButton = document.getElementById("play-btn");

function createPeg(type, x, y) {
  const baseColor = PEG_CONFIG[type].color;
  return {
    type,
    x,
    y,
    radius: PEG_RADIUS,
    points: PEG_CONFIG[type].points,
    color: baseColor,
    activeColor: lightenHexColor(baseColor, 0.35),
    isActive: false,
    activeFor: 0,
  };
}

function applyPegType(peg, type) {
  const baseColor = PEG_CONFIG[type].color;
  peg.type = type;
  peg.points = PEG_CONFIG[type].points;
  peg.color = baseColor;
  peg.activeColor = lightenHexColor(baseColor, 0.35);
}

function lightenHexColor(hex, amount) {
  const cleanHex = hex.replace("#", "");
  const r = parseInt(cleanHex.slice(0, 2), 16);
  const g = parseInt(cleanHex.slice(2, 4), 16);
  const b = parseInt(cleanHex.slice(4, 6), 16);

  const lr = Math.round(r + (255 - r) * amount);
  const lg = Math.round(g + (255 - g) * amount);
  const lb = Math.round(b + (255 - b) * amount);

  return `rgb(${lr}, ${lg}, ${lb})`;
}

function createBasicBall() {
  return createBallFromType(BALL_TYPES.BASIC);
}

function getBallRestitution(ball) {
  const config = BALL_TYPE_CONFIG[ball.type] || BALL_TYPE_CONFIG[BALL_TYPES.BASIC];
  return config.restitution ?? WALL_BOUNCE;
}

function createBallFromType(type) {
  const config = BALL_TYPE_CONFIG[type] || BALL_TYPE_CONFIG[BALL_TYPES.BASIC];
  const colorByType = {
    [BALL_TYPES.BASIC]: "#ffffff",
    [BALL_TYPES.SMALL]: "#ffffff",
    [BALL_TYPES.LARGE]: "#ffffff",
    [BALL_TYPES.MAGIC]: "#67e8f9",
    [BALL_TYPES.GLASS]: "rgba(230, 242, 255, 0.52)",
    [BALL_TYPES.FIRE]: "#dc2626",
    [BALL_TYPES.BOMB]: "#000000",
    [BALL_TYPES.LIGHT]: "#e4e4e7",
    [BALL_TYPES.HEAVY]: "#3f3f46",
  };
  return {
    type,
    x: canvas.width / 2,
    y: 32,
    radius: config.radius,
    color: colorByType[type] ?? "#ffffff",
    vx: 0,
    vy: 0,
    pegBounces: 0,
  };
}

function recycleMagicBallToTop(ball) {
  ball.y = 32;
  ball.vy = Math.max(120, Math.abs(ball.vy) * 0.35);
}

function randomBallType() {
  const values = Object.values(BALL_TYPES);
  const randomIndex = Math.floor(Math.random() * values.length);
  return values[randomIndex];
}

function buildRandomBallQueue(amount) {
  const queue = [];
  for (let i = 0; i < amount; i += 1) {
    queue.push(randomBallType());
  }
  return queue;
}

function syncBallsLeft() {
  game.ballsLeft = game.ballQueue.length;
}

function getNextBallTypeLabel() {
  const nextType = game.ballQueue[0];
  if (!nextType) {
    return "-";
  }
  return BALL_TYPE_CONFIG[nextType].label;
}

function spawnAimingBallFromQueue() {
  const nextType = game.ballQueue[0];
  if (!nextType) {
    game.ball = null;
    return;
  }
  game.ball = createBallFromType(nextType);
}

function createBucket() {
  return {
    width: BUCKET_WIDTH,
    height: BUCKET_HEIGHT,
    x: (canvas.width - BUCKET_WIDTH) / 2,
    y: canvas.height - 30,
    vx: BUCKET_SPEED,
    color: "#ffffff",
  };
}

function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = array[i];
    array[i] = array[j];
    array[j] = temp;
  }
}

function generateLevelPegs() {
  const slots = [];
  const rows = 7;
  const cols = 7;
  const spacingX = 44;
  const spacingY = 46;
  const baseX = canvas.width / 2 - ((cols - 1) * spacingX) / 2;
  const startY = 180;

  for (let row = 0; row < rows; row += 1) {
    const rowOffset = row % 2 === 0 ? 0 : spacingX / 2;
    for (let col = 0; col < cols; col += 1) {
      const x = baseX + col * spacingX + rowOffset;
      const y = startY + row * spacingY;
      const hasSpace = x > 24 && x < canvas.width - 24;
      if (hasSpace) {
        slots.push({ x, y });
      }
    }
  }

  const pegTypes = [];
  for (let i = 0; i < PEG_CONFIG[PEG_TYPES.BLUE].amount; i += 1) {
    pegTypes.push(PEG_TYPES.BLUE);
  }
  for (let i = 0; i < PEG_CONFIG[PEG_TYPES.ORANGE].amount; i += 1) {
    pegTypes.push(PEG_TYPES.ORANGE);
  }
  for (let i = 0; i < PEG_CONFIG[PEG_TYPES.PURPLE].amount; i += 1) {
    pegTypes.push(PEG_TYPES.PURPLE);
  }

  shuffleArray(pegTypes);

  const pegs = [];
  for (let i = 0; i < pegTypes.length && i < slots.length; i += 1) {
    const slot = slots[i];
    const type = pegTypes[i];
    pegs.push(createPeg(type, slot.x, slot.y));
  }

  return pegs;
}

function setState(nextState) {
  game.state = nextState;
}

function startLevel(levelNumber) {
  game.currentLevel = levelNumber;
  game.score = 0;
  game.roundScore = 0;
  game.bombFX = null;
  game.ballQueue = buildRandomBallQueue(STARTING_BALL_COUNT);
  syncBallsLeft();
  game.pegs = generateLevelPegs();
  spawnAimingBallFromQueue();
  game.bucket = createBucket();
  game.orangePegsLeft = PEG_CONFIG[PEG_TYPES.ORANGE].amount;
  playButton.textContent = "Play";
  startMenu.classList.add("is-hidden");
  setState(GAME_STATES.AIMING);
}

function drawCenteredText(text, y, size = 24, color = "#e2e8f0") {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px Arial`;
  ctx.textAlign = "center";
  ctx.fillText(text, canvas.width / 2, y);
}

function drawPeg(peg) {
  ctx.beginPath();
  ctx.fillStyle = peg.isActive ? peg.activeColor : peg.color;
  ctx.arc(peg.x, peg.y, peg.radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawBall(ball) {
  ctx.beginPath();
  ctx.fillStyle = ball.color;
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawBucket(bucket) {
  if (!bucket) {
    return;
  }
  ctx.fillStyle = bucket.color;
  ctx.fillRect(bucket.x, bucket.y, bucket.width, bucket.height);
}

function drawBombWaveEffect() {
  if (!game.bombFX) {
    return;
  }

  const { x, y, elapsed } = game.bombFX;
  const maxR = BOMB_EXPLOSION_RADIUS * 1.55;
  const waveT = Math.min(1, elapsed / BOMB_WAVE_EXPAND_DURATION);
  const easeOut = 1 - (1 - waveT) * (1 - waveT);
  const outerR = maxR * easeOut;
  const alphaOuter = 0.85 * (1 - waveT * 0.55);

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, Math.max(outerR, 4), 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(253, 224, 71, ${alphaOuter})`;
  ctx.lineWidth = 4;
  ctx.stroke();

  const innerElapsed = elapsed - 0.09;
  if (innerElapsed > 0) {
    const innerT = Math.min(1, innerElapsed / BOMB_WAVE_EXPAND_DURATION);
    const innerEase = 1 - (1 - innerT) * (1 - innerT);
    const innerR = maxR * 0.62 * innerEase;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(innerR, 3), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(252, 211, 77, ${0.55 * (1 - innerT * 0.6)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const echoElapsed = elapsed - 0.18;
  if (echoElapsed > 0) {
    const echoT = Math.min(1, echoElapsed / BOMB_WAVE_EXPAND_DURATION);
    const echoEase = 1 - (1 - echoT) * (1 - echoT);
    const echoR = maxR * 0.35 * echoEase;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(echoR, 2), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(254, 249, 195, ${0.35 * (1 - echoT)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.restore();
}

function drawAimGuide() {
  if (!game.ball || !game.aim.isHolding) {
    return;
  }

  const dx = game.aim.pointerX - game.ball.x;
  const dy = game.aim.pointerY - game.ball.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) {
    return;
  }

  const nx = dx / length;
  const ny = dy / length;
  let simX = game.ball.x;
  let simY = game.ball.y;
  let simVx = nx * BALL_SPEED;
  let simVy = ny * BALL_SPEED;
  const simDt = 1 / 60;
  const maxSteps = 180;

  ctx.beginPath();
  ctx.moveTo(simX, simY);

  for (let i = 0; i < maxSteps; i += 1) {
    simVy += GRAVITY * simDt;
    simX += simVx * simDt;
    simY += simVy * simDt;

    ctx.lineTo(simX, simY);

    const outsideCanvas =
      simX < 0 || simX > canvas.width || simY < 0 || simY > canvas.height;
    if (outsideCanvas) {
      break;
    }
  }

  ctx.lineWidth = 3;
  ctx.strokeStyle = "#f8fafc";
  ctx.setLineDash([8, 8]);
  ctx.stroke();
  ctx.setLineDash([]);
}

function getPointerPosition(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

function handlePointerDown(event) {
  if (game.state !== GAME_STATES.AIMING || !game.ball) {
    return;
  }

  const pointer = getPointerPosition(event);
  game.aim.isHolding = true;
  game.aim.pointerX = pointer.x;
  game.aim.pointerY = pointer.y;
}

function handlePointerMove(event) {
  if (!game.aim.isHolding || game.state !== GAME_STATES.AIMING) {
    return;
  }

  const pointer = getPointerPosition(event);
  game.aim.pointerX = pointer.x;
  game.aim.pointerY = pointer.y;
}

function launchBall() {
  if (!game.ball || !game.aim.isHolding || game.ballQueue.length <= 0) {
    return;
  }

  const dx = game.aim.pointerX - game.ball.x;
  const dy = game.aim.pointerY - game.ball.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) {
    game.aim.isHolding = false;
    return;
  }

  const nx = dx / length;
  const ny = dy / length;
  game.ballQueue.shift();
  syncBallsLeft();
  game.ball.vx = nx * BALL_SPEED;
  game.ball.vy = ny * BALL_SPEED;
  game.aim.isHolding = false;
  setState(GAME_STATES.SHOOTING);
}

function handlePointerUp() {
  if (game.state !== GAME_STATES.AIMING) {
    return;
  }
  launchBall();
}

function ballOverlapsPeg(ball, peg) {
  const dx = ball.x - peg.x;
  const dy = ball.y - peg.y;
  const distance = Math.hypot(dx, dy);
  const minDistance = ball.radius + peg.radius;
  return distance > 0 && distance < minDistance;
}

function resolveFireBallPegCollisions(ball) {
  const remaining = [];
  for (const peg of game.pegs) {
    if (!ballOverlapsPeg(ball, peg)) {
      remaining.push(peg);
      continue;
    }
    if (!peg.isActive) {
      game.roundScore += peg.points;
      if (peg.type === PEG_TYPES.ORANGE) {
        game.orangePegsLeft = Math.max(0, game.orangePegsLeft - 1);
      }
    }
  }
  game.pegs = remaining;
}

function reflectBallAgainstPeg(ball, peg) {
  const dx = ball.x - peg.x;
  const dy = ball.y - peg.y;
  const distance = Math.hypot(dx, dy);
  const minDistance = ball.radius + peg.radius;

  if (distance >= minDistance || distance === 0) {
    return false;
  }

  const nx = dx / distance;
  const ny = dy / distance;
  const overlap = minDistance - distance;
  ball.x += nx * overlap;
  ball.y += ny * overlap;

  const dot = ball.vx * nx + ball.vy * ny;
  const restitution = getBallRestitution(ball);
  ball.vx -= 2 * dot * nx;
  ball.vy -= 2 * dot * ny;
  ball.vx *= restitution;
  ball.vy *= restitution;
  return true;
}

function explodeBombBall(ball) {
  for (const peg of game.pegs) {
    if (peg.isActive) {
      continue;
    }
    const dx = peg.x - ball.x;
    const dy = peg.y - ball.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= BOMB_EXPLOSION_RADIUS + peg.radius) {
      activatePeg(peg, BALL_TYPES.BOMB);
    }
  }
}

function activatePeg(peg, ballType) {
  if (peg.isActive) {
    return;
  }

  peg.isActive = true;
  peg.activeFor = 0;
  const scoreMultiplier = ballType === BALL_TYPES.GLASS ? 3 : 1;
  game.roundScore += peg.points * scoreMultiplier;
  if (peg.type === PEG_TYPES.ORANGE) {
    game.orangePegsLeft = Math.max(0, game.orangePegsLeft - 1);
  }
}

function removeExpiredActivePegs(dt) {
  for (const peg of game.pegs) {
    if (!peg.isActive) {
      continue;
    }
    peg.activeFor += dt;
  }

  game.pegs = game.pegs.filter(
    (peg) => !(peg.isActive && peg.activeFor >= PEG_ACTIVE_LIFETIME)
  );
}

function resolveWallBounces(ball) {
  const restitution = getBallRestitution(ball);
  if (ball.x - ball.radius <= 0) {
    ball.x = ball.radius;
    ball.vx = Math.abs(ball.vx) * restitution;
  } else if (ball.x + ball.radius >= canvas.width) {
    ball.x = canvas.width - ball.radius;
    ball.vx = -Math.abs(ball.vx) * restitution;
  }

  if (ball.y - ball.radius <= 0) {
    ball.y = ball.radius;
    ball.vy = Math.abs(ball.vy) * restitution;
  }
}

function finalizeTurn() {
  game.score += game.roundScore;
  game.roundScore = 0;
  game.pegs = game.pegs.filter((peg) => !peg.isActive);
  rotatePurplePeg();

  if (game.orangePegsLeft <= 0) {
    game.ball = null;
    startMenu.classList.remove("is-hidden");
    playButton.textContent = "Volver al inicio";
    setState(GAME_STATES.WIN);
    return;
  }

  if (game.ballQueue.length <= 0) {
    game.ball = null;
    startMenu.classList.remove("is-hidden");
    playButton.textContent = "Volver al inicio";
    setState(GAME_STATES.LOSE);
    return;
  }

  spawnAimingBallFromQueue();
  setState(GAME_STATES.AIMING);
}

function updateBucket(dt) {
  if (!game.bucket) {
    return;
  }

  game.bucket.x += game.bucket.vx * dt;

  if (game.bucket.x <= 0) {
    game.bucket.x = 0;
    game.bucket.vx = Math.abs(game.bucket.vx);
  } else if (game.bucket.x + game.bucket.width >= canvas.width) {
    game.bucket.x = canvas.width - game.bucket.width;
    game.bucket.vx = -Math.abs(game.bucket.vx);
  }
}

function isBallInBucket(ball, bucket) {
  const closestX = Math.max(bucket.x, Math.min(ball.x, bucket.x + bucket.width));
  const closestY = Math.max(bucket.y, Math.min(ball.y, bucket.y + bucket.height));
  const dx = ball.x - closestX;
  const dy = ball.y - closestY;
  return dx * dx + dy * dy <= ball.radius * ball.radius;
}

function rotatePurplePeg() {
  const currentPurple = game.pegs.find((peg) => peg.type === PEG_TYPES.PURPLE);
  if (currentPurple) {
    applyPegType(currentPurple, PEG_TYPES.BLUE);
  }

  const availableBluePegs = game.pegs.filter((peg) => {
    if (peg.type !== PEG_TYPES.BLUE) {
      return false;
    }
    if (!currentPurple) {
      return true;
    }
    return peg !== currentPurple;
  });

  if (availableBluePegs.length === 0) {
    return;
  }

  const randomIndex = Math.floor(Math.random() * availableBluePegs.length);
  const selectedBluePeg = availableBluePegs[randomIndex];
  applyPegType(selectedBluePeg, PEG_TYPES.PURPLE);
}

function updateShooting(dt) {
  if (!game.ball) {
    return;
  }

  removeExpiredActivePegs(dt);

  game.ball.vy += GRAVITY * dt;
  game.ball.x += game.ball.vx * dt;
  game.ball.y += game.ball.vy * dt;
  resolveWallBounces(game.ball);

  if (game.ball.type === BALL_TYPES.FIRE) {
    resolveFireBallPegCollisions(game.ball);
    if (game.orangePegsLeft <= 0) {
      finalizeTurn();
      return;
    }
  } else {
    for (const peg of game.pegs) {
      const collided = reflectBallAgainstPeg(game.ball, peg);
      if (collided) {
        activatePeg(peg, game.ball.type);
        if (game.ball.type === BALL_TYPES.GLASS) {
          game.ball.pegBounces += 1;
          if (game.ball.pegBounces >= GLASS_MAX_PEG_BOUNCES) {
            finalizeTurn();
            return;
          }
        }
        if (game.ball.type === BALL_TYPES.BOMB) {
          game.ball.pegBounces += 1;
          if (game.ball.pegBounces >= BOMB_MAX_PEG_BOUNCES) {
            const burstX = game.ball.x;
            const burstY = game.ball.y;
            explodeBombBall(game.ball);
            game.ball = null;
            game.bombFX = { x: burstX, y: burstY, elapsed: 0 };
            setState(GAME_STATES.BOMB_AFTERMATH);
            return;
          }
        }
      }
    }
  }

  if (game.bucket && isBallInBucket(game.ball, game.bucket)) {
    game.ballQueue.push(randomBallType());
    syncBallsLeft();
    if (game.ball.type === BALL_TYPES.MAGIC) {
      recycleMagicBallToTop(game.ball);
      return;
    }
    finalizeTurn();
    return;
  }

  const isBelowScreen = game.ball.y - game.ball.radius > canvas.height;
  if (isBelowScreen) {
    finalizeTurn();
  }
}

function renderMenu() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawCenteredText("Variabble", 80, 34, "#38bdf8");
  drawCenteredText("Presiona Play para comenzar", 130, 18);
}

function renderAiming() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  renderHud();

  for (const peg of game.pegs) {
    drawPeg(peg);
  }

  if (game.ball) {
    drawBall(game.ball);
  }
  drawBucket(game.bucket);

  drawAimGuide();
}

function renderShooting() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  renderHud();

  for (const peg of game.pegs) {
    drawPeg(peg);
  }

  if (game.ball) {
    drawBall(game.ball);
  }
  drawBucket(game.bucket);
}

function renderBombAftermath() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  renderHud();

  for (const peg of game.pegs) {
    drawPeg(peg);
  }

  drawBucket(game.bucket);
  drawBombWaveEffect();
}

function renderHud() {
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "700 14px Arial";
  ctx.textAlign = "left";
  ctx.fillText(`Score: ${game.score}`, 16, 40);
  ctx.fillText(`Ronda: +${game.roundScore}`, 16, 62);
  ctx.fillText(`Naranjas restantes: ${game.orangePegsLeft}`, 16, 84);
  ctx.fillText(`Pelotas restantes: ${game.ballsLeft}`, 16, 106);
  ctx.fillText(`Siguiente: ${getNextBallTypeLabel()}`, 16, 128);
}

function renderLose() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawCenteredText("YOU LOSE", canvas.height / 2 - 20, 40, "#fb7185");
  drawCenteredText(`Puntaje final: ${game.score}`, canvas.height / 2 + 20, 20);
}

function renderWin() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawCenteredText("YOU WIN", canvas.height / 2 - 20, 40, "#4ade80");
  drawCenteredText(`Puntaje final: ${game.score}`, canvas.height / 2 + 20, 20);
}

function render() {
  if (game.state === GAME_STATES.MENU) {
    renderMenu();
    return;
  }

  if (game.state === GAME_STATES.AIMING) {
    renderAiming();
    return;
  }

  if (game.state === GAME_STATES.SHOOTING) {
    renderShooting();
    return;
  }

  if (game.state === GAME_STATES.BOMB_AFTERMATH) {
    renderBombAftermath();
    return;
  }

  if (game.state === GAME_STATES.LOSE) {
    renderLose();
    return;
  }

  if (game.state === GAME_STATES.WIN) {
    renderWin();
  }
}

function updateBombAftermath(dt) {
  removeExpiredActivePegs(dt);
  game.bombFX.elapsed += dt;
  if (game.bombFX.elapsed >= BOMB_ROUND_END_DELAY) {
    game.bombFX = null;
    finalizeTurn();
  }
}

function update(dt) {
  if (
    game.state === GAME_STATES.AIMING ||
    game.state === GAME_STATES.SHOOTING ||
    game.state === GAME_STATES.BOMB_AFTERMATH
  ) {
    updateBucket(dt);
  }

  if (game.state === GAME_STATES.SHOOTING) {
    updateShooting(dt);
  } else if (game.state === GAME_STATES.BOMB_AFTERMATH) {
    updateBombAftermath(dt);
  }
}

function gameLoop(timestamp) {
  if (!game.lastTime) {
    game.lastTime = timestamp;
  }
  const dt = Math.min((timestamp - game.lastTime) / 1000, 0.033);
  game.lastTime = timestamp;

  update(dt);
  render();
  requestAnimationFrame(gameLoop);
}

playButton.addEventListener("click", () => {
  startLevel(1);
});

canvas.addEventListener("pointerdown", handlePointerDown);
canvas.addEventListener("pointermove", handlePointerMove);
canvas.addEventListener("pointerup", handlePointerUp);
canvas.addEventListener("pointercancel", handlePointerUp);

requestAnimationFrame(gameLoop);
