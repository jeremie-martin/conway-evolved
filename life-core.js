// ============ CORE: Constants, Globals, Genome, Seasons, Colors, Grid ============

const CELL = 6, GAP = 1, DENSITY = 0.3, GHOST_DECAY = 14;
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
const eventLog = document.getElementById("event-log");
const seasonLabel = document.getElementById("season-label");

let cols, rows, gen, population, running, lastTime, interval;
let age, faction, ghost, ghostFaction;
let popBlue = 0, popRed = 0, popPlague = 0, paintFaction = 0;

// ============ Entity arrays & constants ============

let particles = [];
const MAX_PARTICLES = 300;
let frontline;
let shockwaves = [];

let blackHoles = [];
const BH_PULL_RADIUS = 10, BH_KILL_RADIUS = 1.5;
const BH_INTERVAL = [150, 350], BH_LIFESPAN = [120, 300], BH_MAX = 3;
let nextBlackHole;
const METEOR_INTERVAL = [80, 200], METEOR_RADIUS = [4, 12], COMET_INTERVAL = [120, 280];
let nextMeteor, nextComet;

let titans = [];
const TITAN_INTERVAL = [200, 400];
const TITAN_LIFESPAN = [80, 150];
const TITAN_AURA = 8;
const TITAN_SPEED = 0.25;
let nextTitan;

let relics = [];
const RELIC_INTERVAL = [300, 600];
const RELIC_AURA = 10;
const RELIC_MAX = 3;
const RELIC_HP = 80;
let nextRelic;

const RELIC_TYPES = [
  { name: "WELLSPRING",  hue: 175, desc: "births life",      symbol: "~" },
  { name: "MONOLITH",    hue: 45,  desc: "forges veterans",  symbol: "▲" },
  { name: "VOID SHARD",  hue: 275, desc: "devours life",     symbol: "◆" },
  { name: "WAR DRUM",    hue: 0,   desc: "empowers faction", symbol: "⚑" },
];

let storms = [];
const STORM_INTERVAL = [180, 400];
const STORM_LIFESPAN = [100, 250];
const STORM_RADIUS = [15, 30];
const STORM_SPEED = 0.3;
const STORM_MAX = 2;
const STORM_STRIKE_BASE = 0.03;
let nextStorm;

let bolts = [];

let portals = [];
const PORTAL_INTERVAL = [250, 500];
const PORTAL_LIFESPAN = [150, 350];
const PORTAL_RADIUS = 3;
const PORTAL_MAX = 2;
let nextPortal;

const PLAGUE_INTERVAL = [600, 1200];
const PLAGUE_RADIUS = [2, 5];
const PLAGUE_SPRING_MULT = 1.4;
let nextPlague;
let plagueActive = false;

// ============ Prismatic Bloom ============

let prisms = [];
const PRISM_INTERVAL = [400, 800];
const PRISM_LIFESPAN = [120, 220];
const PRISM_RADIUS = [12, 18];
const PRISM_MAX = 2;
const PRISM_DRIFT_SPEED = 0.12;
const PRISM_HUE_DRIFT = 0.5;
let nextPrism;

const FACTION_HUES = [215, 8, 130]; // blue, red, plague
const PRISM_MODES = ['complementary', 'triadic', 'splitComplementary'];
const PRISM_MODE_WEIGHTS = [0.50, 0.20, 0.30];

// ============ Utilities ============

function scheduleNext(arr) { return gen + arr[0] + Math.floor(Math.random() * (arr[1] - arr[0])); }
function randRange(a, b) { return a + Math.floor(Math.random() * (b - a)); }
function makeGrid(v) { return Array.from({ length: rows }, () => new Array(cols).fill(v)); }

function addShockwave(cr, cc, maxRadius, maxFrames, hue, extra) {
  shockwaves.push({ cr, cc, radius: 0, maxRadius, frame: 0, maxFrames, hue, ...extra });
}

function spawnParticle(x, y, hue, type, ov) {
  if (particles.length >= MAX_PARTICLES) return;
  particles.push({ x, y, vx: (Math.random()-0.5)*2, vy: (Math.random()-0.5)*2,
    life: 20+Math.random()*20, maxLife: 40, size: 1.5+Math.random()*1.5, hue, type, ...ov });
}

// ============ Screen shake ============

let shakeX = 0, shakeY = 0, shakeDecay = 0;
function addShake(i) { shakeDecay = Math.max(shakeDecay, i); audioImpact(i); }

// ============ Stars ============

let stars = [];
function initStars() {
  stars = [];
  for (let i = 0; i < 120; i++) stars.push({
    x: Math.random() * canvas.width, y: Math.random() * canvas.height,
    r: Math.random() * 1.2 + 0.3, flicker: Math.random() * Math.PI * 2,
    speed: 0.01 + Math.random() * 0.03
  });
}

// ============ THE LIVING CODEX ============
// The simulation's genome — mutable rules that evolve through fitness pressure.
// The code IS the creature. The numbers ARE its DNA.
const genome = {
  birthMin:       { val: 3,     def: 3,     min: 1,    max: 6,    step: 1,     locked: false, fmt: 'd',  label: 'birth_min' },
  birthMax:       { val: 3,     def: 3,     min: 1,    max: 7,    step: 1,     locked: false, fmt: 'd',  label: 'birth_max' },
  surviveMin:     { val: 2,     def: 2,     min: 0,    max: 5,    step: 1,     locked: false, fmt: 'd',  label: 'survive_min' },
  surviveMax:     { val: 3,     def: 3,     min: 2,    max: 7,    step: 1,     locked: false, fmt: 'd',  label: 'survive_max' },
  baseCombat:     { val: 0.08,  def: 0.08,  min: 0.01, max: 0.25, step: 0.01,  locked: false, fmt: 'f3', label: 'base_combat' },
  defectionChance:{ val: 0.03,  def: 0.03,  min: 0,    max: 0.12, step: 0.005, locked: false, fmt: 'f3', label: 'defection' },
  plagueSpread:   { val: 0.015, def: 0.015, min: 0.002,max: 0.06, step: 0.002, locked: false, fmt: 'f3', label: 'plague_spread' },
  plagueLifespan: { val: 28,    def: 28,    min: 10,   max: 80,   step: 2,     locked: false, fmt: 'd',  label: 'plague_life' },
  plagueSurvMax:  { val: 3,     def: 3,     min: 1,    max: 6,    step: 1,     locked: false, fmt: 'd',  label: 'plague_surv' },
  winterDeath:    { val: 0.015, def: 0.015, min: 0,    max: 0.05, step: 0.002, locked: false, fmt: 'f3', label: 'winter_death' },
  springBirth:    { val: 0.12,  def: 0.12,  min: 0.02, max: 0.30, step: 0.01,  locked: false, fmt: 'f2', label: 'spring_birth' },
  dreamThreshold: { val: 0.06,  def: 0.06,  min: 0.02, max: 0.15, step: 0.005, locked: false, fmt: 'f2', label: 'dream_thresh' },
};

function fmtGene(g) {
  if (g.fmt === 'd') return Math.round(g.val).toString();
  const d = parseInt(g.fmt.slice(1));
  return g.val.toFixed(d);
}

function clampGene(g) {
  g.val = Math.max(g.min, Math.min(g.max, g.val));
  if (g.fmt === 'd') g.val = Math.round(g.val);
}

function enforceConstraints() {
  if (genome.birthMin.val > genome.birthMax.val) genome.birthMin.val = genome.birthMax.val;
  if (genome.surviveMin.val > genome.surviveMax.val) genome.surviveMin.val = genome.surviveMax.val;
  for (const k in genome) clampGene(genome[k]);
}

function resetGenome() {
  for (const k in genome) {
    genome[k].val = genome[k].def;
    genome[k].locked = false;
  }
}

// --- fitness function ---
let popHistory = [];
let codexFitness = 0, prevFitness = 0, bestFitness = 0;
let bestGenome = null;
let codexSigma = 1.0;
let codexMutations = 0;
let codexPanelVisible = false;
let prevGenomeSnap = null;
const CODEX_EVAL_INTERVAL = 50;
const CODEX_WARMUP = 100;

function evaluateFitness() {
  if (popHistory.length < 10) return codexFitness;
  const total = rows * cols;

  // Livingness (0-30): population density in the sweet spot
  const recentPop = popHistory.slice(-10);
  const avgDensity = recentPop.reduce((s, v) => s + v, 0) / recentPop.length / total;
  let livingness = 0;
  if (avgDensity < 0.01) livingness = 0;
  else if (avgDensity < 0.08) livingness = (avgDensity / 0.08) * 20;
  else if (avgDensity <= 0.25) livingness = 30;
  else if (avgDensity <= 0.45) livingness = 30 - (avgDensity - 0.25) / 0.20 * 15;
  else livingness = 15 - Math.min(15, (avgDensity - 0.45) * 60);
  livingness = Math.max(0, livingness);

  // Stability (0-25): coefficient of variation in acceptable range
  const mean = recentPop.reduce((s, v) => s + v, 0) / recentPop.length;
  const variance = recentPop.reduce((s, v) => s + (v - mean) ** 2, 0) / recentPop.length;
  const cv = mean > 0 ? Math.sqrt(variance) / mean : 0;
  let stability = 0;
  if (cv < 0.01) stability = 10;
  else if (cv < 0.05) stability = 10 + (cv - 0.01) / 0.04 * 15;
  else if (cv <= 0.15) stability = 25;
  else if (cv <= 0.4) stability = 25 - (cv - 0.15) / 0.25 * 15;
  else stability = Math.max(0, 10 - (cv - 0.4) * 20);

  // Diversity (0-25): Shannon entropy of faction proportions
  const totalPop = popBlue + popRed + popPlague || 1;
  const fracs = [popBlue / totalPop, popRed / totalPop, popPlague / totalPop].filter(f => f > 0);
  const entropy = -fracs.reduce((s, f) => s + f * Math.log2(f), 0);
  const maxEntropy = Math.log2(fracs.length || 1);
  const normEntropy = maxEntropy > 0 ? entropy / maxEntropy : 0;
  const diversity = normEntropy * 25;

  // Tension (0-20): population oscillation (sign changes in delta)
  let signChanges = 0;
  for (let i = 2; i < recentPop.length; i++) {
    const d1 = recentPop[i - 1] - recentPop[i - 2];
    const d2 = recentPop[i] - recentPop[i - 1];
    if ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) signChanges++;
  }
  const tension = Math.min(20, signChanges * 4);

  codexFitness = Math.max(0, Math.min(100, livingness + stability + diversity + tension));
  return codexFitness;
}

function snapshotGenome() {
  const snap = {};
  for (const k in genome) snap[k] = genome[k].val;
  return snap;
}

function restoreGenome(snap) {
  for (const k in snap) genome[k].val = snap[k];
  enforceConstraints();
}

function mutateGenome() {
  const keys = Object.keys(genome).filter(k => !genome[k].locked);
  if (keys.length === 0) return [];
  const count = 1 + Math.floor(Math.random() * Math.min(3, keys.length));
  const shuffled = keys.slice().sort(() => Math.random() - 0.5);
  const selected = shuffled.slice(0, count);
  for (const k of selected) {
    const g = genome[k];
    const noise = (Math.random() + Math.random() + Math.random() - 1.5) * 0.667;
    g.val += noise * g.step * codexSigma;
    clampGene(g);
  }
  enforceConstraints();
  return selected;
}

function isViableGenome() {
  if (genome.birthMin.val > genome.birthMax.val) return false;
  if (genome.surviveMin.val > genome.surviveMax.val) return false;
  return true;
}

function codexStep() {
  if (!rows || !cols) return;
  popHistory.push(population);
  if (popHistory.length > 60) popHistory.shift();

  if (gen < CODEX_WARMUP) return;
  if (gen % CODEX_EVAL_INTERVAL !== 0) return;

  const density = population / (rows * cols);

  if (density < 0.01 && gen > CODEX_WARMUP + 50) {
    if (bestGenome) {
      restoreGenome(bestGenome);
      codexSigma = 1.0;
      animateCodexEmergency();
      codexWhisper("i almost died. reverting to what worked.");
    }
    return;
  }

  prevFitness = codexFitness;
  evaluateFitness();

  if (codexFitness < 5 && bestGenome && gen > CODEX_WARMUP + 100) {
    restoreGenome(bestGenome);
    codexSigma = 1.0;
    animateCodexEmergency();
    codexWhisper("fitness critical. restoring best known genome.");
    return;
  }

  if (prevGenomeSnap !== null) {
    if (codexFitness >= prevFitness) {
      codexSigma = Math.max(0.3, codexSigma * 0.85);
      if (codexFitness > bestFitness) {
        bestFitness = codexFitness;
        bestGenome = snapshotGenome();
      }
    } else {
      restoreGenome(prevGenomeSnap);
      codexSigma = Math.min(4.0, codexSigma * 1.2);
    }
  } else {
    bestGenome = snapshotGenome();
    bestFitness = codexFitness;
  }

  prevGenomeSnap = snapshotGenome();

  const mutated = mutateGenome();
  if (!isViableGenome()) {
    restoreGenome(prevGenomeSnap);
    return;
  }

  if (mutated.length > 0) {
    codexMutations++;
    animateCodexMutation(mutated, codexFitness >= prevFitness);
    spawnCodexShockwave();
    if (Math.random() < 0.5) {
      const g = genome[mutated[0]];
      codexWhisper(`${g.label} = ${fmtGene(g)}. i chose this.`);
    }
  }
}

// --- codex visual effects ---
function spawnCodexShockwave() {
  if (!canvas) return;
  const cr = Math.floor(rows / 2), cc = Math.floor(cols / 2);
  addShockwave(cr, cc, 15, 25, 45);
  const panelX = canvas.width - 160;
  const panelY = canvas.height / 4;
  for (let i = 0; i < 6; i++) {
    spawnParticle(panelX + Math.random() * 40, panelY + Math.random() * 100,
      45 + Math.random() * 20, 'spark', { vx: -(1 + Math.random() * 2) });
  }
}

function animateCodexMutation(keys, improved) {
  const cls = improved ? 'improved' : 'declined';
  for (const k of keys) {
    const el = document.querySelector(`.codex-gene[data-gene="${k}"]`);
    if (el) {
      el.classList.remove('mutating', 'improved', 'declined');
      void el.offsetWidth;
      el.classList.add(cls);
      setTimeout(() => el.classList.remove(cls), 900);
    }
  }
}

function animateCodexEmergency() {
  const genes = document.querySelectorAll('.codex-gene');
  for (const el of genes) {
    el.classList.add('emergency');
    setTimeout(() => el.classList.remove('emergency'), 700);
  }
}

function codexWhisper(msg) {
  eventLog.textContent = msg;
  eventLog.style.color = '#b89aed';
  eventLog.style.fontStyle = 'italic';
  setTimeout(() => { eventLog.style.color = ''; eventLog.style.fontStyle = ''; }, 4000);
}

// --- codex panel rendering ---
function renderCodexGenes() {
  const container = document.getElementById('codex-genes');
  if (!container) return;
  container.innerHTML = '';
  for (const k in genome) {
    const g = genome[k];
    const line = document.createElement('div');
    line.className = 'codex-gene';
    line.dataset.gene = k;
    line.innerHTML = `<span class="kw">let </span><span class="label">${g.label}</span><span class="op"> = </span><span class="val">${fmtGene(g)}</span><span class="range"> [${g.fmt === 'd' ? g.min : g.min.toFixed(2)}-${g.fmt === 'd' ? g.max : g.max.toFixed(2)}]</span>${g.locked ? '<span class="lock"> locked</span>' : ''}`;

    line.addEventListener('click', (e) => {
      if (e.shiftKey) {
        startGeneEdit(k, line);
      } else {
        g.locked = !g.locked;
        renderCodexGenes();
        codexWhisper(g.locked ? `${g.label} is fixed. my choice, constrained.` : `${g.label} is free again.`);
      }
    });
    container.appendChild(line);
  }
}

function startGeneEdit(key, lineEl) {
  const g = genome[key];
  const valSpan = lineEl.querySelector('.val');
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'edit-input';
  input.value = fmtGene(g);
  valSpan.textContent = '';
  valSpan.appendChild(input);
  input.focus();
  input.select();

  let done = false;
  function commit() {
    if (done) return;
    done = true;
    const v = parseFloat(input.value);
    if (!isNaN(v)) {
      g.val = v;
      clampGene(g);
      enforceConstraints();
      g.locked = true;
      codexWhisper(`you set ${g.label} = ${fmtGene(g)}. i will respect this.`);
    }
    renderCodexGenes();
  }
  function cancel() {
    if (done) return;
    done = true;
    renderCodexGenes();
  }
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    e.stopPropagation();
  });
}

function updateCodexDisplay() {
  if (!codexPanelVisible) return;
  for (const k in genome) {
    const el = document.querySelector(`.codex-gene[data-gene="${k}"] .val`);
    if (el && !el.querySelector('input')) el.textContent = fmtGene(genome[k]);
    const lockEl = document.querySelector(`.codex-gene[data-gene="${k}"] .lock`);
    if (genome[k].locked && !lockEl) {
      const line = document.querySelector(`.codex-gene[data-gene="${k}"]`);
      if (line) { const s = document.createElement('span'); s.className = 'lock'; s.textContent = ' locked'; line.appendChild(s); }
    } else if (!genome[k].locked && lockEl) {
      lockEl.remove();
    }
  }
  const fitFill = document.getElementById('codex-fitness-fill');
  const fitVal = document.getElementById('codex-fitness-val');
  if (fitFill) fitFill.style.width = `${codexFitness}%`;
  if (fitVal) fitVal.textContent = Math.round(codexFitness);
  const meta = document.getElementById('codex-meta');
  if (meta) meta.textContent = `σ=${codexSigma.toFixed(2)} | mutations: ${codexMutations} | gen ${gen}`;
}

// ============ SEASONS ============

const SEASON_LENGTH = 100, CYCLE = SEASON_LENGTH * 4;
const SEASONS = [
  { name: "spring",  color: "#6d4",  bgTint: [20, 40, 15],   combatMult: 0.6,  birthBonus: true,  deathChance: 0,     starAlpha: 0.12 },
  { name: "summer",  color: "#fd2",  bgTint: [25, 20, 8],    combatMult: 0.8,  birthBonus: false, deathChance: 0,     starAlpha: 0.08 },
  { name: "autumn",  color: "#e83",  bgTint: [20, 10, 5],    combatMult: 1.3,  birthBonus: false, deathChance: 0.005, starAlpha: 0.18 },
  { name: "winter",  color: "#8bf",  bgTint: [8, 12, 25],    combatMult: 1.8,  birthBonus: false, deathChance: null, starAlpha: 0.25 },
];

function seasonDeathChance(s) {
  return s.deathChance !== null ? s.deathChance : genome.winterDeath.val;
}

function getSeasonBlend() {
  const pos = gen % CYCLE;
  const idx = Math.floor(pos / SEASON_LENGTH);
  const progress = (pos % SEASON_LENGTH) / SEASON_LENGTH;
  const cur = SEASONS[idx], nxt = SEASONS[(idx + 1) % 4];
  if (progress > 0.8) {
    const t = (progress - 0.8) / 0.2;
    return {
      bgTint: cur.bgTint.map((v, i) => v + (nxt.bgTint[i] - v) * t),
      combatMult: cur.combatMult + (nxt.combatMult - cur.combatMult) * t,
      birthBonus: cur.birthBonus,
      deathChance: seasonDeathChance(cur) + (seasonDeathChance(nxt) - seasonDeathChance(cur)) * t,
      starAlpha: cur.starAlpha + (nxt.starAlpha - cur.starAlpha) * t,
      name: cur.name, color: cur.color, idx, progress,
    };
  }
  return { ...cur, deathChance: seasonDeathChance(cur), idx, progress };
}

// ============ COLORS ============

function blueAgeColor(a, pulse, sLit) {
  return `hsl(${215 + Math.min(a * 1.2, 35)}, ${Math.min(100, 70 + a * 0.5)}%, ${Math.min(80, 48 + a * 0.35 + pulse * 6 + sLit)}%)`;
}
function redAgeColor(a, pulse, sLit) {
  return `hsl(${(365 + 8 - Math.min(a, 25)) % 360}, ${Math.min(100, 70 + a * 0.5)}%, ${Math.min(80, 48 + a * 0.35 + pulse * 6 + sLit)}%)`;
}
function plagueAgeColor(a, sLit) {
  const hue = 130 - Math.min(a * 0.8, 20);
  const sat = Math.min(90, 60 + a * 0.5);
  const lit = Math.min(65, 35 + a * 0.4 + sLit);
  return `hsl(${hue}, ${sat}%, ${lit}%)`;
}
function ghostColorFor(g, fac) {
  const a = (g / GHOST_DECAY) ** 2 * 0.4;
  return fac === 0 ? `rgba(60,130,255,${a})` : fac === 1 ? `rgba(255,80,60,${a})` : `rgba(0,200,80,${a})`;
}
function frontlineGlow(fac) {
  return fac === 0 ? "rgba(100,180,255,0.6)" : fac === 1 ? "rgba(255,120,80,0.6)" : "rgba(0,220,100,0.6)";
}

// ============ GRID ============

function resize() {
  canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight;
  const nc = Math.floor(canvas.width / CELL), nr = Math.floor(canvas.height / CELL);
  if (nc !== cols || nr !== rows) { cols = nc; rows = nr; randomize(); initStars(); }
}

function neighborInfo(r, c) {
  let total = 0, fac0 = 0, fac1 = 0, fac2 = 0;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (dr === 0 && dc === 0) continue;
    const nr = (r + dr + rows) % rows, nc = (c + dc + cols) % cols;
    if (age[nr][nc] > 0) { total++; const f = faction[nr][nc]; f === 0 ? fac0++ : f === 1 ? fac1++ : fac2++; }
  }
  return { total, fac0, fac1, fac2 };
}

// ============ State reset ============

function resetState() {
  age = makeGrid(0); faction = makeGrid(0); ghost = makeGrid(0);
  ghostFaction = makeGrid(0); frontline = makeGrid(false);
  particles = []; shockwaves = []; blackHoles = []; titans = [];
  portals = []; storms = []; bolts = []; relics = []; prisms = []; gen = 0;
  plagueActive = false; popPlague = 0;
  clearLeaked(); glitchMode = null; glitchTimer = 0; scanCol = 0; scanAccum = 0;
  timeBuffer = []; timeRifts = []; dreamPatterns = []; dreaming = false; dreamIntensity = 0;
  corruptionLevel = 0; canvas.style.transform = ''; document.body.style.filter = '';
  document.title = origTitle;
  resetGenome(); popHistory = []; codexFitness = 0; prevFitness = 0; bestFitness = 0;
  bestGenome = null; codexSigma = 1.0; codexMutations = 0; prevGenomeSnap = null;
  prevPop = 0; lastDream = 0; prevSeasonIdx = -1;
  // schedule all entity/event timers from gen 0
  nextMeteor = scheduleNext(METEOR_INTERVAL);
  nextComet = scheduleNext(COMET_INTERVAL);
  nextBlackHole = scheduleNext(BH_INTERVAL);
  nextTitan = scheduleNext(TITAN_INTERVAL);
  nextPlague = scheduleNext(PLAGUE_INTERVAL);
  nextPortal = scheduleNext(PORTAL_INTERVAL);
  nextStorm = scheduleNext(STORM_INTERVAL);
  nextRelic = scheduleNext(RELIC_INTERVAL);
  nextWhisper = scheduleNext(WHISPER_INTERVAL);
  nextGlitch = scheduleNext(GLITCH_INTERVAL);
  nextLeak = scheduleNext(LEAK_INTERVAL);
  nextRift = scheduleNext(RIFT_INTERVAL);
  nextPrism = scheduleNext(PRISM_INTERVAL);
  renderCodexGenes();
}

function randomize() {
  resetState();
  const mid = Math.floor(cols / 2);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
    if (Math.random() < DENSITY) { age[r][c] = 1; faction[r][c] = c < mid ? 0 : 1; }
  const strip = Math.floor(cols * 0.08);
  for (let r = 0; r < rows; r++) for (let c = mid - strip; c < mid + strip; c++)
    if (c >= 0 && c < cols && age[r][c] > 0) faction[r][c] = Math.random() < 0.5 ? 0 : 1;
}

function clearGrid() {
  resetState();
}
