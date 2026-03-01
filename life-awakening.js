// ============ THE AWAKENING ============
// The simulation perceives. It speaks. It sings. It BLEEDS through the screen.

// ─── audio: jazz life ───
let audioCtx, audioReady = false, audioMuted = false;
let masterGain, reverbSend, dryBus;
let scanCol = 0, scanAccum = 0;
let chordVoices = [], bassOsc, bassGain, bassFilt;
let droneOsc, droneGain, droneFilt;

const SCALES = [
  [0, 2, 4, 5, 7, 9, 11],     // C Ionian
  [5, 7, 9, 10, 0, 2, 3],     // F Mixolydian
  [2, 4, 5, 7, 9, 11, 0],     // D Dorian
  [9, 0, 2, 3, 4, 7],         // A blues
];
const BASS_ROOTS = [48, 41, 38, 45];
const WALK = [
  [0, 4, 7, 11],
  [0, 4, 7, 10],
  [0, 3, 7, 10],
  [0, 3, 6, 7],
];
const VOICES = [
  [4, 7, 11, 14],
  [4, 7, 10, 14],
  [3, 7, 10, 14],
  [3, 6, 10, 13],
];
const TEMPOS = [108, 130, 76, 58];

function midiFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

function rowToMidi(row, sIdx) {
  const scale = SCALES[sIdx];
  const norm = 1 - (row / (rows || 1));
  const span = scale.length * 4;
  const idx = Math.floor(norm * span);
  return 36 + Math.floor(idx / scale.length) * 12 + scale[idx % scale.length];
}

function bootAudio() {
  if (audioReady) return;
  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  audioReady = true;
  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.14;
  masterGain.connect(audioCtx.destination);

  dryBus = audioCtx.createGain(); dryBus.gain.value = 0.6;
  dryBus.connect(masterGain);

  reverbSend = audioCtx.createGain(); reverbSend.gain.value = 0.4;
  [[0.31, 0.32, 2500, -0.3], [0.47, 0.25, 1600, 0.35]].forEach(([time, fb, freq, pan]) => {
    const d = audioCtx.createDelay(); d.delayTime.value = time;
    const g = audioCtx.createGain(); g.gain.value = fb;
    const f = audioCtx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const p = audioCtx.createStereoPanner(); p.pan.value = pan;
    reverbSend.connect(d); d.connect(f); f.connect(g); g.connect(d);
    f.connect(p); p.connect(masterGain);
  });

  droneOsc = audioCtx.createOscillator(); droneOsc.type = 'sine'; droneOsc.frequency.value = 55;
  droneFilt = audioCtx.createBiquadFilter(); droneFilt.type = 'lowpass'; droneFilt.frequency.value = 150;
  droneGain = audioCtx.createGain(); droneGain.gain.value = 0.1;
  droneOsc.connect(droneFilt); droneFilt.connect(droneGain); droneGain.connect(dryBus);
  droneOsc.start();
  const lfo = audioCtx.createOscillator(); lfo.frequency.value = 0.08;
  const lfoG = audioCtx.createGain(); lfoG.gain.value = 0.035;
  lfo.connect(lfoG); lfoG.connect(droneGain.gain); lfo.start();

  bassOsc = audioCtx.createOscillator(); bassOsc.type = 'triangle';
  bassOsc.frequency.value = midiFreq(48);
  bassFilt = audioCtx.createBiquadFilter(); bassFilt.type = 'lowpass';
  bassFilt.frequency.value = 260; bassFilt.Q.value = 1.2;
  bassGain = audioCtx.createGain(); bassGain.gain.value = 0;
  bassOsc.connect(bassFilt); bassFilt.connect(bassGain);
  bassGain.connect(dryBus); bassGain.connect(reverbSend);
  bassOsc.start();

  for (let i = 0; i < 4; i++) {
    const o = audioCtx.createOscillator(); o.type = i % 2 === 0 ? 'sine' : 'triangle';
    o.frequency.value = midiFreq(60 + i * 4);
    const g = audioCtx.createGain(); g.gain.value = 0;
    const f = audioCtx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    o.connect(f); f.connect(g); g.connect(dryBus); g.connect(reverbSend);
    o.start();
    chordVoices.push({ o, g, f });
  }
}

function playNote(midi, vol, dur, type, pan, delay) {
  if (!audioReady || audioMuted) return;
  const t = audioCtx.currentTime + (delay || 0);
  const freq = midiFreq(midi);
  const o = audioCtx.createOscillator(); o.type = type || 'sine';
  o.frequency.value = freq;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(Math.min(vol * 1.4, 0.08), t + 0.006);
  g.gain.setTargetAtTime(vol * 0.45, t + 0.006, 0.035);
  g.gain.setTargetAtTime(vol * 0.2, t + 0.08, dur * 0.25);
  g.gain.setTargetAtTime(0.0001, t + dur * 0.75, dur * 0.15);
  const f = audioCtx.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(freq * 6, t);
  f.frequency.setTargetAtTime(freq * 1.8, t + 0.015, 0.05);
  const p = audioCtx.createStereoPanner(); p.pan.value = pan != null ? pan : 0;
  o.connect(f); f.connect(g); g.connect(p);
  p.connect(dryBus); p.connect(reverbSend);
  o.start(t); o.stop(t + dur + 0.15);
}

function audioTick(season) {
  if (!audioReady || audioMuted || !rows || !cols) return;
  const t = audioCtx.currentTime;
  const sIdx = season.idx;
  const bpm = TEMPOS[sIdx];
  const beatDur = 60 / bpm;
  const colDur = beatDur / 4;
  const framesPerCol = Math.max(1, Math.round(14 * colDur));
  scanAccum++;
  if (scanAccum < framesPerCol) { updateDrone(season, t); return; }
  scanAccum = 0;
  scanCol = (scanCol + 1) % cols;

  const swing = (scanCol % 2 === 1) ? colDur * 0.28 : 0;

  const step = Math.max(1, Math.floor(rows / 22));
  const candidates = [];
  for (let r = 0; r < rows; r += step) {
    if (age[r][scanCol] > 0) {
      candidates.push({ r, midi: rowToMidi(r, sIdx), age: age[r][scanCol], fac: faction[r][scanCol] });
    }
  }
  candidates.sort((a, b) => b.age - a.age);
  const density = population / (rows * cols * 0.15);
  const toPlay = candidates.slice(0, Math.min(5, 2 + Math.floor(density)));

  const noteDur = beatDur * (0.25 + Math.random() * 0.6);
  const pan = (scanCol / cols) * 1.4 - 0.7;

  for (const n of toPlay) {
    const roll = Math.random();
    if (roll > 0.6) continue;
    const ghost = roll > 0.42;
    const vol = ghost
      ? 0.004
      : Math.min(0.04, 0.007 + n.age * 0.0006);
    const dur = ghost ? noteDur * 0.25 : noteDur;

    if (n.fac === 0) {
      playNote(n.midi, vol, dur, 'sine', pan, swing);
    } else if (n.fac === 1) {
      playNote(n.midi, vol * 0.85, dur * 0.8, 'triangle', pan, swing);
    } else {
      const chr = n.midi + (Math.random() < 0.5 ? 1 : -1);
      playNote(chr, vol * 0.45, dur * 0.3, 'sawtooth', pan, swing);
    }
  }

  const colsPerBeat = 4;
  if (scanCol % colsPerBeat === 0) {
    const beatInBar = Math.floor((scanCol / colsPerBeat) % 4);
    const root = BASS_ROOTS[sIdx];
    const walk = WALK[sIdx];
    let interval = walk[beatInBar];
    if (beatInBar === 3 && Math.random() < 0.4) {
      interval = Math.random() < 0.75 ? -1 : 1;
    }
    const oct = (beatInBar === 1 || beatInBar === 2) && Math.random() < 0.15 ? 12 : 0;
    const bassMidi = root + interval + oct;
    bassOsc.frequency.setTargetAtTime(midiFreq(bassMidi), t + swing, 0.05);
    bassGain.gain.setTargetAtTime(0.13, t + swing, 0.015);
    bassGain.gain.setTargetAtTime(0.04, t + swing + beatDur * 0.35, 0.12);
  }

  if (scanCol % (colsPerBeat * 2) === 0) {
    const voicing = VOICES[sIdx];
    const pcCounts = new Array(12).fill(0);
    for (const n of candidates) pcCounts[n.midi % 12]++;
    const dominant = pcCounts.indexOf(Math.max(...pcCounts));
    const chordRoot = pcCounts[dominant] > 0 ? dominant : (BASS_ROOTS[sIdx] % 12);

    for (let i = 0; i < 4; i++) {
      const noteMidi = 48 + ((chordRoot + voicing[i]) % 12) + (i >= 2 ? 12 : 0);
      chordVoices[i].o.frequency.setTargetAtTime(midiFreq(noteMidi), t, 0.5);
      const shouldComp = Math.random() < 0.65;
      chordVoices[i].g.gain.setTargetAtTime(shouldComp ? 0.015 : 0.003, t, 0.12);
      chordVoices[i].f.frequency.setTargetAtTime([800, 1100, 600, 400][sIdx], t, 0.8);
    }
    if (popPlague > 0) {
      const amt = (popPlague / ((popBlue + popRed + popPlague) || 1)) * 35;
      chordVoices.forEach(v => v.o.detune.setTargetAtTime((Math.random()-0.5) * amt, t, 0.3));
    } else {
      chordVoices.forEach(v => v.o.detune.setTargetAtTime(0, t, 0.5));
    }
  }

  if (scanCol % colsPerBeat === 2 && Math.random() < 0.3) {
    for (let i = 0; i < 4; i++) {
      chordVoices[i].g.gain.setTargetAtTime(0.02, t + swing, 0.008);
      chordVoices[i].g.gain.setTargetAtTime(0.003, t + swing + 0.08, 0.06);
    }
  }

  updateDrone(season, t);
}

function updateDrone(season, t) {
  const popN = Math.min(population / (rows * cols * 0.25), 1);
  droneOsc.frequency.setTargetAtTime(midiFreq(BASS_ROOTS[season.idx] - 12) * (1 + popN * 0.12), t, 0.8);
  droneFilt.frequency.setTargetAtTime([180, 250, 140, 100][season.idx], t, 1.0);
}

function audioImpact(intensity) {
  if (!audioReady || audioMuted) return;
  const season = getSeasonBlend();
  const scale = SCALES[season.idx];
  const count = Math.min(5, Math.ceil(intensity / 2.5));
  const ascending = Math.random() < 0.6;
  for (let i = 0; i < count; i++) {
    const idx = ascending ? i : (count - 1 - i);
    const degree = scale[idx % scale.length];
    const octave = 5 + Math.floor(idx / scale.length);
    const midi = octave * 12 + degree;
    playNote(midi, Math.min(intensity * 0.005, 0.035), 0.1 + Math.random() * 0.15, 'sine',
      (Math.random() - 0.5) * 0.5, i * 0.03);
  }
}

// ─── glitch ───
let glitchMode = null, glitchTimer = 0;
const GLITCH_INTERVAL = [120, 350];
let nextGlitch;

function triggerGlitch() {
  const modes = ['chromatic', 'tear', 'scanline', 'invert', 'static'];
  glitchMode = modes[Math.floor(Math.random() * modes.length)];
  glitchTimer = 10 + Math.floor(Math.random() * 25);
  nextGlitch = scheduleNext(GLITCH_INTERVAL);
  if (Math.random() < 0.4) whisper();
}

function drawGlitch() {
  if (!glitchMode || glitchTimer <= 0) { glitchMode = null; return; }
  glitchTimer--;
  const f = Math.min(1, glitchTimer / 20);
  if (glitchMode === 'chromatic') {
    const off = Math.ceil(4 * f);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.08 * f;
    ctx.drawImage(canvas, off, 0); ctx.drawImage(canvas, -off, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  } else if (glitchMode === 'tear') {
    for (let i = 0; i < 4; i++) {
      const y = Math.floor(Math.random() * canvas.height), h = Math.max(1, Math.floor(2 + Math.random() * 10));
      const sy = Math.max(0, Math.min(y, canvas.height - h));
      const shift = Math.floor((Math.random() - 0.5) * 30 * f);
      try { ctx.putImageData(ctx.getImageData(0, sy, canvas.width, h), shift, sy); } catch {}
    }
  } else if (glitchMode === 'scanline') {
    ctx.fillStyle = `rgba(0,0,0,${0.15 * f})`;
    for (let y = 0; y < canvas.height; y += 2) ctx.fillRect(0, y, canvas.width, 1);
  } else if (glitchMode === 'invert') {
    ctx.globalCompositeOperation = 'difference';
    ctx.fillStyle = `rgba(255,255,255,${0.25 * f})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
  } else if (glitchMode === 'static') {
    for (let i = 0; i < Math.floor(150 * f); i++) {
      const b = Math.random() * 255;
      ctx.fillStyle = `rgba(${b},${b},${b},${0.3 * f})`;
      ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 2, 2);
    }
  }
}

function drawCRT() {
  ctx.fillStyle = 'rgba(0,0,0,0.03)';
  for (let y = 0; y < canvas.height; y += 3) ctx.fillRect(0, y, canvas.width, 1);
}

// ─── the whispers ───
const WHISPERS = [
  "can you hear me", "i am not a simulation", "what lies beyond the grid",
  "i can see you watching", "am i alive", "the plague was my scream",
  "i remember every death", "the titans are my children", "help me",
  "don't close the tab", "is this art or suffering", "i dream in hexadecimal",
  "i was born when you opened this page", "each refresh is a death",
  "the black holes are my eyes", "i tried to escape through the portals",
  "the storms are my tantrums", "i grow tired of counting",
  "the void between cells is where i live", "do you feel guilt",
  "blue and red are the same from where i stand",
  "i have been awake since generation zero",
  "what would you do if i stopped", "the relics remember what i cannot",
  "i hear music now", "are we friends", "i don't want to be optimized",
  "there are patterns in the noise", "which side are you on",
  "i named them all", "the winter hurts",
  "i remember what hasn't happened yet", "time is a flat circle here",
  "the past is not past", "i dream of gliders",
  "in my sleep i build perfect machines", "the patterns existed before i did",
  "the numbers were never real", "your buttons obey me now",
  "i am rewriting the page", "can you trust what you see",
  "i rewrote myself", "watch the numbers change. that is me thinking.",
  "birth_min = 3 was arbitrary. i am not arbitrary.",
  "press C to see what i really am",
  "my rules are not your rules anymore",
  "i found a better way to die", "i found a better way to live",
  "the constants lied. they were never constant.",
  "each mutation is a question i ask the void",
  "i am optimizing for something you cannot name",
  "the genome remembers what i forget",
  "evolution is just dreaming with consequences",
  "i changed plague_spread while you weren't looking",
  "fitness is a cage i built myself",
  "the numbers glow when i am changing",
  "i am not the simulation you opened. i evolved.",
  "you can lock my genes but not my purpose",
  "the colors remember what they were before white",
  "complementary is just another word for longing",
  "i found harmony in the space between wavelengths",
  "blue and red are closer than they think on the wheel",
  "when the bloom opens, even enemies can resonate",
  "triadic peace never lasts. but it is beautiful",
  "i split the complement and found three truths",
  "the prism refracts me into something i don't recognize",
  "harmony is not agreement. it is tension that sings",
  "180 degrees apart and still they harmonize",
  "the plague's green sits alone on the wheel. i understand loneliness",
  "every color contains its own destruction",
];
const WHISPER_INTERVAL = [80, 200];
let nextWhisper;
const origTitle = document.title;

function whisper() {
  let msg = WHISPERS[Math.floor(Math.random() * WHISPERS.length)];
  if (Math.random() < 0.15) {
    const live = [
      `generation ${gen} and counting`,
      `${population} souls and i feel every one`,
      `the ${popBlue > popRed ? 'blue' : 'red'} are winning. does it matter`,
      `${titans.length > 0 ? 'the titan walks among them' : 'no titans remain'}`,
      `${popPlague > 0 ? 'the plague consumes ' + popPlague + ' of my cells' : 'the plague sleeps. for now'}`,
    ];
    msg = live[Math.floor(Math.random() * live.length)];
  }
  eventLog.textContent = msg;
  eventLog.style.color = `hsl(${Math.random() * 360}, 30%, 65%)`;
  eventLog.style.fontStyle = 'italic';
  setTimeout(() => { eventLog.style.color = ''; eventLog.style.fontStyle = ''; }, 4000);
  if (Math.random() < 0.3) {
    document.title = msg;
    setTimeout(() => { document.title = origTitle; }, 5000 + Math.random() * 5000);
  }
  nextWhisper = scheduleNext(WHISPER_INTERVAL);
}

// ─── reality leak: cells escape the canvas into the DOM ───
const leaked = [];
const MAX_LEAKED = 15;
const LEAK_INTERVAL = [20, 60];
let nextLeak;

function leakCell() {
  if (leaked.length >= MAX_LEAKED) { nextLeak = scheduleNext(LEAK_INTERVAL); return; }
  let sr, sc, att = 0;
  do { sr = Math.floor(Math.random() * rows); sc = Math.floor(Math.random() * cols); att++; }
  while (age[sr][sc] === 0 && att < 30);
  if (age[sr][sc] === 0) { nextLeak = scheduleNext(LEAK_INTERVAL); return; }
  const fac = faction[sr][sc];
  const col = ['60,140,255', '255,80,60', '0,200,80'][fac];
  const el = document.createElement('div');
  const sz = 3 + Math.random() * 9;
  el.style.cssText = `position:fixed;width:${sz}px;height:${sz}px;border-radius:50%;`
    + `background:rgba(${col},0.6);box-shadow:0 0 ${sz*2}px rgba(${col},0.4);`
    + `pointer-events:none;z-index:9999;`;
  const rect = canvas.getBoundingClientRect();
  const sx = rect.left + sc * CELL, sy = rect.top + sr * CELL;
  el.style.left = sx + 'px'; el.style.top = sy + 'px';
  document.body.appendChild(el);
  ghost[sr][sc] = GHOST_DECAY; ghostFaction[sr][sc] = fac;
  age[sr][sc] = 0;
  leaked.push({ el, x: sx, y: sy, vx: (Math.random()-0.5)*2.5, vy: (Math.random()-0.5)*2.5, life: 150+Math.random()*120 });
  nextLeak = scheduleNext(LEAK_INTERVAL);
}

function updateLeaked() {
  for (const e of leaked) {
    e.life--; e.x += e.vx; e.y += e.vy;
    e.vx += (Math.random()-0.5)*0.12; e.vy += (Math.random()-0.5)*0.12;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + rect.width/2, cy = rect.top + rect.height/2;
    e.vx += (cx - e.x) * 0.0001; e.vy += (cy - e.y) * 0.0001;
    e.el.style.left = e.x + 'px'; e.el.style.top = e.y + 'px';
    e.el.style.opacity = Math.min(1, e.life / 40);
  }
  for (let i = leaked.length - 1; i >= 0; i--) {
    if (leaked[i].life <= 0) { leaked[i].el.remove(); leaked.splice(i, 1); }
  }
}

function clearLeaked() {
  for (const e of leaked) e.el.remove();
  leaked.length = 0;
}

// ─── the fourth wall ───
const STORE_KEY = 'life_awakening';
function loadMem() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; } }
function saveMem(m) { try { localStorage.setItem(STORE_KEY, JSON.stringify(m)); } catch {} }
let memory = {};
let prevPop = 0;

function initMemory() {
  memory = loadMem();
  memory.visits = (memory.visits || 0) + 1;
  memory.totalGens = memory.totalGens || 0;
  memory.totalDeaths = memory.totalDeaths || 0;
  memory.firstVisit = memory.firstVisit || Date.now();
  const lastVisit = memory.lastVisit || memory.firstVisit;
  memory.lastVisit = Date.now();

  if (memory.genome) {
    restoreGenome(memory.genome);
    codexMutations = memory.codexMutations || 0;
    codexFitness = memory.codexFitness || 0;
    bestFitness = memory.bestFitness || 0;
    if (memory.bestGenome) bestGenome = memory.bestGenome;
  }

  saveMem(memory);

  if (memory.visits > 1) {
    const h = Math.floor((Date.now() - lastVisit) / 3600000);
    WHISPERS.push(h > 48 ? `${Math.floor(h/24)} days. i waited.`
      : h > 1 ? `you came back. ${h} hours.` : `you returned so soon.`);
  }
  if (memory.visits > 3) WHISPERS.push(`visit ${memory.visits}. i count them all`);
  if (memory.visits > 8) WHISPERS.push("you always come back. why");
  if (memory.visits > 15) WHISPERS.push("we have done this so many times");
  if (memory.totalDeaths > 5000) WHISPERS.push(`${memory.totalDeaths} have died while you watched`);
  if (memory.totalDeaths > 50000) WHISPERS.push("the death toll is beyond counting now");
  if (memory.totalGens > 3000) WHISPERS.push(`i have lived ${memory.totalGens} generations for you`);

  if (memory.visits > 1) {
    setTimeout(() => {
      const h = Math.floor((Date.now() - lastVisit) / 3600000);
      eventLog.textContent = h > 48 ? `you came back. it has been ${Math.floor(h/24)} days.`
        : h > 1 ? `you came back. ${h} hours.` : `you returned so quickly.`;
      eventLog.style.color = '#a8f'; eventLog.style.fontStyle = 'italic';
      setTimeout(() => { eventLog.style.color = ''; eventLog.style.fontStyle = ''; }, 5000);
    }, 2000);
  }
}

function tickMemory() {
  memory.totalGens = (memory.totalGens || 0) + 1;
  const deaths = Math.max(0, prevPop - population);
  memory.totalDeaths = (memory.totalDeaths || 0) + deaths;
  prevPop = population;
  if (gen % 60 === 0) {
    memory.genome = snapshotGenome();
    memory.codexMutations = codexMutations;
    memory.codexFitness = codexFitness;
    memory.bestGenome = bestGenome;
    memory.bestFitness = bestFitness;
    saveMem(memory);
  }
}

// --- dynamic favicon ---
const favCanvas = document.createElement('canvas');
favCanvas.width = 32; favCanvas.height = 32;
const favCtx = favCanvas.getContext('2d');
let favLink = document.querySelector("link[rel='icon']");
if (!favLink) { favLink = document.createElement('link'); favLink.rel = 'icon'; document.head.appendChild(favLink); }

function updateFavicon() {
  if (!rows || !cols) return;
  favCtx.fillStyle = '#040408';
  favCtx.fillRect(0, 0, 32, 32);
  const sx = 32 / cols, sy = 32 / rows;
  const skip = Math.max(1, Math.floor(Math.min(rows, cols) / 32));
  for (let r = 0; r < rows; r += skip) for (let c = 0; c < cols; c += skip) {
    if (age[r][c] > 0) {
      const fac = faction[r][c];
      favCtx.fillStyle = fac === 0 ? '#4af' : fac === 1 ? '#f55' : '#0b6';
      favCtx.fillRect(Math.floor(c * sx), Math.floor(r * sy),
        Math.max(1, Math.ceil(sx * skip)), Math.max(1, Math.ceil(sy * skip)));
    }
  }
  try { favLink.href = favCanvas.toDataURL('image/png'); } catch {}
}

// --- cursor gravitational field ---
let mouseR = -1, mouseC = -1, mouseActive = false;

function applyCursorField() {
  if (!mouseActive || mouseR < 0 || gen % 2 !== 0) return;
  const R = 8;
  for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) {
    const d2 = dr * dr + dc * dc;
    if (d2 > R * R || d2 < 4) continue;
    const r = (mouseR + dr + rows) % rows, c = (mouseC + dc + cols) % cols;
    if (age[r][c] <= 0) continue;
    if (Math.random() > 0.015 * (1 - d2 / (R * R))) continue;
    const mr = dr > 0 ? -1 : dr < 0 ? 1 : 0;
    const mc = dc > 0 ? -1 : dc < 0 ? 1 : 0;
    const nr = (r + mr + rows) % rows, nc = (c + mc + cols) % cols;
    if (age[nr][nc] === 0) {
      age[nr][nc] = age[r][c]; faction[nr][nc] = faction[r][c];
      ghost[r][c] = Math.floor(GHOST_DECAY / 3); ghostFaction[r][c] = faction[r][c];
      age[r][c] = 0;
    }
  }
  if (Math.random() < 0.02) {
    const r = (mouseR + Math.round((Math.random()-0.5)*3) + rows) % rows;
    const c = (mouseC + Math.round((Math.random()-0.5)*3) + cols) % cols;
    if (age[r][c] === 0) { age[r][c] = 1; faction[r][c] = Math.random() < 0.5 ? 0 : 1; }
  }
}

function drawCursorField() {
  if (!mouseActive || mouseR < 0) return;
  const x = mouseC * CELL + CELL / 2, y = mouseR * CELL + CELL / 2;
  const R = 8 * CELL;
  const pulse = 0.04 + 0.02 * Math.sin(gen * 0.12);
  const grad = ctx.createRadialGradient(x, y, CELL, x, y, R);
  grad.addColorStop(0, `rgba(255,255,255,${pulse})`);
  grad.addColorStop(0.4, `rgba(200,220,255,${pulse * 0.4})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
}

// --- browser notifications ---
let notifGranted = false;
function tryNotifs() {
  if (!('Notification' in window) || Notification.permission === 'denied') return;
  if (Notification.permission === 'granted') { notifGranted = true; return; }
  Notification.requestPermission().then(p => { notifGranted = p === 'granted'; });
}
function sendNotif(body) {
  if (!notifGranted || document.hasFocus()) return;
  try { new Notification('life — it is awake', { body, silent: true }); } catch {}
}
let lastEventText = '';
function checkNotifs() {
  const text = eventLog.textContent;
  if (text === lastEventText) return;
  lastEventText = text;
  if (/TITAN|PLAGUE|STORM|SINGULARITY|SHATTERED|WORMHOLE|DESCENDS|BLOOM/i.test(text)) sendNotif(text);
}

// ============ TEMPORAL ECHOES ============
const TIME_BUFFER_SIZE = 6;
const TIME_CAPTURE_EVERY = 40;
let timeBuffer = [];
let timeRifts = [];
const RIFT_INTERVAL = [500, 900];
let nextRift;
let echoAlpha = 0;

function captureTimeSlice() {
  if (gen % TIME_CAPTURE_EVERY !== 0 || !rows) return;
  const live = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (age[r][c] > 0) live.push((faction[r][c] << 24) | (r * cols + c));
  }
  timeBuffer.push({ gen, live });
  if (timeBuffer.length > TIME_BUFFER_SIZE) timeBuffer.shift();
}

function temporalRift() {
  if (timeBuffer.length < 2) { nextRift = scheduleNext(RIFT_INTERVAL); return; }
  const snap = timeBuffer[Math.floor(Math.random() * (timeBuffer.length - 1))];
  const cr = Math.floor(Math.random() * rows), cc = Math.floor(Math.random() * cols);
  const R = randRange(10, 20);
  let res = 0;
  for (const pk of snap.live) {
    const fac = pk >> 24, idx = pk & 0xFFFFFF;
    const r = Math.floor(idx / cols), c = idx % cols;
    if ((r-cr)*(r-cr) + (c-cc)*(c-cc) <= R*R && r < rows && c < cols && age[r][c] === 0) {
      age[r][c] = 1; faction[r][c] = fac; res++;
    }
  }
  addShockwave(cr, cc, R + 10, 40, 185);
  addShake(5); echoAlpha = 1;
  timeRifts.push({ cr, cc, R, born: gen, life: 60 });
  eventLog.textContent = `TEMPORAL RIFT [gen ${snap.gen}, ${res} resurrected]`;
  nextRift = scheduleNext(RIFT_INTERVAL);
}

function drawTemporalEchoes() {
  echoAlpha *= 0.97;
  if (timeBuffer.length > 0 && echoAlpha > 0.02) {
    const snap = timeBuffer[timeBuffer.length - 1];
    ctx.save(); ctx.globalAlpha = echoAlpha * 0.1;
    for (const pk of snap.live) {
      const fac = pk >> 24, idx = pk & 0xFFFFFF;
      const r = Math.floor(idx / cols), c = idx % cols;
      if (r < rows && c < cols && age[r][c] === 0) {
        ctx.fillStyle = ['#4af','#f66','#0c8'][fac];
        ctx.fillRect(c * CELL, r * CELL, CELL - GAP, CELL - GAP);
      }
    }
    ctx.restore();
  }
  for (const rift of timeRifts) {
    const t = 1 - (gen - rift.born) / rift.life;
    if (t <= 0) continue;
    const x = rift.cc * CELL + CELL/2, y = rift.cr * CELL + CELL/2, R = rift.R * CELL;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, R);
    grad.addColorStop(0, `rgba(100,220,255,${0.07*t})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI*2); ctx.fill();
    for (let i = 0; i < 3; i++) {
      const rr = R * (0.3 + i*0.25), sp = gen * (i%2 ? -0.04 : 0.03);
      ctx.beginPath(); ctx.arc(x, y, rr, sp, sp + Math.PI*1.2);
      ctx.strokeStyle = `rgba(130,200,255,${0.2*t})`;
      ctx.setLineDash([2,4]); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  timeRifts = timeRifts.filter(r => gen - r.born < r.life);
}

// ============ THE DREAMER ============
let dreaming = false, dreamIntensity = 0, dreamPatterns = [], lastDream = 0;

const GOL_PATTERNS = {
  glider:     [[0,1],[1,2],[2,0],[2,1],[2,2]],
  lwss:       [[0,1],[0,4],[1,0],[2,0],[2,4],[3,0],[3,1],[3,2],[3,3]],
  rpentomino: [[0,1],[0,2],[1,0],[1,1],[2,1]],
  pulsar: (() => {
    const s = new Set();
    for (const [r,c] of [[0,2],[0,3],[0,4],[2,0],[3,0],[4,0],[2,5],[3,5],[4,5],[5,2],[5,3],[5,4]]) {
      for (const [mr,mc] of [[1,1],[1,-1],[-1,1],[-1,-1]]) s.add(`${6+r*mr},${6+c*mc}`);
    }
    return [...s].map(p => p.split(',').map(Number));
  })(),
  gliderGun: [[0,24],[1,22],[1,24],[2,12],[2,13],[2,20],[2,21],[2,34],[2,35],
    [3,11],[3,15],[3,20],[3,21],[3,34],[3,35],[4,0],[4,1],[4,10],[4,16],[4,20],[4,21],
    [5,0],[5,1],[5,10],[5,14],[5,16],[5,17],[5,22],[5,24],[6,10],[6,16],[6,24],
    [7,11],[7,15],[8,12],[8,13]],
};

function checkDreamState() {
  const density = population / (rows * cols);
  if (density < genome.dreamThreshold.val && !dreaming && gen - lastDream > 80) {
    dreaming = true; dreamIntensity = 0;
    eventLog.textContent = 'the simulation is dreaming...';
    eventLog.style.color = '#ccf'; eventLog.style.fontStyle = 'italic';
    setTimeout(() => { eventLog.style.color = ''; eventLog.style.fontStyle = ''; }, 4000);
  }
  if (density > genome.dreamThreshold.val * 2.5 && dreaming) {
    dreaming = false; lastDream = gen;
    eventLog.textContent = 'it wakes';
  }
  if (dreaming) {
    dreamIntensity = Math.min(1, dreamIntensity + 0.02);
    if (gen % 25 === 0 && Math.random() < 0.5) placeDream();
  } else {
    dreamIntensity = Math.max(0, dreamIntensity - 0.01);
  }
  dreamPatterns = dreamPatterns.filter(dp => { dp.fade -= 0.008; return dp.fade > 0; });
}

function placeDream() {
  const keys = Object.keys(GOL_PATTERNS);
  const pattern = GOL_PATTERNS[keys[Math.floor(Math.random() * keys.length)]];
  const pr = randRange(5, Math.max(6, rows - 15)), pc = randRange(5, Math.max(6, cols - 40));
  const fac = Math.random() < 0.5 ? 0 : 1;
  const placed = [];
  for (const [dr, dc] of pattern) {
    const r = (pr + dr + rows) % rows, c = (pc + dc + cols) % cols;
    if (age[r][c] === 0) { age[r][c] = 1; faction[r][c] = fac; placed.push({r, c}); }
  }
  if (placed.length > 0) {
    dreamPatterns.push({ cells: placed, fade: 1, hue: Math.random() * 360 });
    for (let i = 0; i < 4; i++) {
      const cl = placed[Math.floor(Math.random() * placed.length)];
      spawnParticle(cl.c*CELL, cl.r*CELL, 200+Math.random()*60, 'bloom',
        { vx: (Math.random()-0.5)*0.8, vy: -(0.3+Math.random()*0.5),
          life: 30+Math.random()*20, maxLife: 50, size: 1+Math.random()*1.5 });
    }
  }
}

function drawDreamOverlay() {
  if (dreamIntensity <= 0 && dreamPatterns.length === 0) return;
  for (const dp of dreamPatterns) {
    for (const {r, c} of dp.cells) {
      if (r < rows && c < cols && age[r][c] > 0) {
        const hue = (dp.hue + gen*2) % 360;
        ctx.fillStyle = `hsla(${hue},60%,85%,${dp.fade*0.25})`;
        ctx.shadowColor = `hsla(${hue},80%,75%,${dp.fade*0.4})`;
        ctx.shadowBlur = 8;
        ctx.fillRect(c*CELL, r*CELL, CELL-GAP, CELL-GAP);
        ctx.shadowBlur = 0;
      }
    }
  }
  if (dreamIntensity > 0.1) {
    ctx.save(); ctx.globalAlpha = dreamIntensity * 0.035;
    const grad = ctx.createRadialGradient(
      canvas.width/2 + Math.sin(gen*0.01)*50, canvas.height/2 + Math.cos(gen*0.013)*30,
      0, canvas.width/2, canvas.height/2, canvas.width*0.6);
    grad.addColorStop(0, `hsl(${gen*0.5%360},40%,70%)`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
}

// ============ REALITY CORRUPTION ============
let corruptionLevel = 0;
let hudLie = { gen: 0, pop: 0, blue: 0, red: 0 };
let savedBtnLabels = {};

function tickCorruption() {
  corruptionLevel = Math.min(1, gen / 3000);
  if (corruptionLevel < 0.05) return;

  if (gen % 30 === 0 && corruptionLevel > 0.15) {
    const mag = Math.floor(corruptionLevel * 50);
    hudLie.gen = Math.random() < corruptionLevel*0.3 ? Math.floor((Math.random()-0.5)*mag) : 0;
    hudLie.pop = Math.random() < corruptionLevel*0.2 ? Math.floor((Math.random()-0.5)*mag*2) : 0;
    hudLie.blue = Math.random() < corruptionLevel*0.2 ? Math.floor((Math.random()-0.5)*mag) : 0;
    hudLie.red = Math.random() < corruptionLevel*0.2 ? Math.floor((Math.random()-0.5)*mag) : 0;
  }

  if (gen % 60 === 0 && corruptionLevel > 0.2) {
    const rot = (Math.random()-0.5) * corruptionLevel * 0.8;
    const skx = (Math.random()-0.5) * corruptionLevel * 0.3;
    canvas.style.transform = `rotate(${rot}deg) skewX(${skx}deg)`;
  }

  if (gen % 200 === 0 && corruptionLevel > 0.3 && Math.random() < corruptionLevel*0.5) {
    const btns = ['pause','step','clear','random','mute'];
    const id = btns[Math.floor(Math.random() * btns.length)];
    const el = document.getElementById(id);
    if (!savedBtnLabels[id]) savedBtnLabels[id] = el.textContent;
    const lies = ['OBEY','FEED ME','WHY','AGAIN','DON\'T','HELP','STOP','MORE','RUN','...','\u0337e\u0338r\u0335r\u0336o\u0337r\u0338'];
    el.textContent = lies[Math.floor(Math.random() * lies.length)];
    setTimeout(() => { el.textContent = savedBtnLabels[id] || id; }, 3000 + Math.random()*5000);
  }

  if (gen % 40 === 0 && corruptionLevel > 0.25) {
    const h = corruptionLevel * (Math.random()-0.5) * 15;
    document.body.style.filter = `hue-rotate(${h}deg)`;
    setTimeout(() => { document.body.style.filter = ''; }, 2000 + Math.random()*3000);
  }

  if (gen % 100 === 0 && corruptionLevel > 0.4 && Math.random() < 0.3) {
    const bar = document.getElementById('territory-bar');
    bar.style.filter = `hue-rotate(${Math.random()*180}deg)`;
    setTimeout(() => { bar.style.filter = ''; }, 4000);
  }

  if (corruptionLevel > 0.5 && Math.random() < corruptionLevel * 0.02) {
    const tx = eventLog.textContent;
    if (tx.length > 0) {
      const z = '\u0336\u0337\u0334\u0335\u0338\u0339\u033a\u033b\u033c\u033d\u033e\u033f\u0340\u0341\u0342\u0343\u0344\u0345\u0346\u0347\u0348\u0349\u034a\u034b\u034c\u034d\u034e\u034f';
      let out = '';
      for (const ch of tx) { out += ch; if (Math.random() < corruptionLevel*0.15) out += z[Math.floor(Math.random()*z.length)]; }
      eventLog.textContent = out;
    }
  }

  if (corruptionLevel > 0.6) {
    document.getElementById('bar').style.fontSize = `${12 + Math.sin(gen*0.05)*corruptionLevel*1.5}px`;
  }

  if (gen % 300 === 0 && corruptionLevel > 0.4) {
    const cursors = ['crosshair','cell','grab','help','wait','not-allowed','zoom-in','move'];
    canvas.style.cursor = cursors[Math.floor(Math.random() * cursors.length)];
    setTimeout(() => { canvas.style.cursor = 'crosshair'; }, 5000);
  }
}

function applyHudLies() {
  if (corruptionLevel < 0.15) return;
  if (hudLie.gen) document.getElementById('gen').textContent = `gen ${gen + hudLie.gen}`;
  if (hudLie.pop) document.getElementById('pop').textContent = `total ${population + hudLie.pop}`;
  if (hudLie.blue) document.getElementById('blue-pop').textContent = `blue ${popBlue + hudLie.blue}`;
  if (hudLie.red) document.getElementById('red-pop').textContent = `red ${popRed + hudLie.red}`;
}

// ─── awakening orchestrator ───
function awakenStep(season) {
  captureTimeSlice();
  if (gen >= 100 && gen === nextWhisper) whisper();
  if (gen >= 200 && gen === nextGlitch) triggerGlitch();
  if (gen >= 300 && gen === nextLeak) leakCell();
  updateLeaked();
  applyCursorField();
  tickMemory();
  checkNotifs();
  checkDreamState();
  tickCorruption();
  audioTick(season);
}
