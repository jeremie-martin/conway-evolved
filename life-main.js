// ============ STEP ============

let prevSeasonIdx = -1;

function step() {
  if (gen === nextMeteor) meteorStrike();
  if (gen === nextComet) cometPass();
  if (gen === nextBlackHole) spawnBlackHole();
  if (gen === nextTitan) spawnTitan();
  if (gen === nextPlague) spawnPlague();
  if (gen === nextPortal) spawnPortalPair();
  if (gen === nextStorm) spawnStorm();
  if (gen === nextRelic) spawnRelic();
  if (gen === nextRift) temporalRift();
  applyBlackHoles();
  applyPortals();
  applyRelics();
  titanStep();

  const season = getSeasonBlend();
  const combatChance = genome.baseCombat.val * season.combatMult;
  if (season.idx !== prevSeasonIdx) { prevSeasonIdx = season.idx; if (gen > 0) eventLog.textContent = `${season.name} has come`; }
  applyStorms(season);
  awakenStep(season);

  // build titan aura map for shield effect
  const shielded = makeGrid(false);
  for (const t of titans) {
    const br = Math.round(t.r), bc = Math.round(t.c);
    for (let dr = -TITAN_AURA; dr <= TITAN_AURA; dr++) for (let dc = -TITAN_AURA; dc <= TITAN_AURA; dc++) {
      if (dr * dr + dc * dc > TITAN_AURA * TITAN_AURA) continue;
      const r = (br + dr + rows) % rows, c = (bc + dc + cols) % cols;
      if (age[r][c] > 0 && faction[r][c] === t.fac) shielded[r][c] = true;
    }
  }

  // plague mechanics
  if (plagueActive) { plagueSpread(season); plagueDecay(); }
  if (plagueActive && popPlague === 0 && gen > 10) plagueActive = false;

  const nextAge = makeGrid(0), nextFaction = makeGrid(0), nextFrontline = makeGrid(false);
  population = 0; popBlue = 0; popRed = 0; popPlague = 0;

  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const info = neighborInfo(r, c);
    const alive = age[r][c] > 0;
    const myFac = faction[r][c];
    const isPlague = myFac === 2;

    if (isPlague && alive) {
      if (info.total >= 1 && info.total <= genome.plagueSurvMax.val) {
        nextAge[r][c] = age[r][c] + 1;
        nextFaction[r][c] = 2;
        if (info.fac0 > 0 || info.fac1 > 0) nextFrontline[r][c] = true;
      } else {
        nextAge[r][c] = 0;
        ghost[r][c] = GHOST_DECAY; ghostFaction[r][c] = 2;
      }
    } else if (alive && !isPlague && (info.total >= genome.surviveMin.val && info.total <= genome.surviveMax.val)) {
      nextAge[r][c] = age[r][c] + 1;
      nextFaction[r][c] = myFac;
      const allies = myFac === 0 ? info.fac0 : info.fac1;
      const enemies = (myFac === 0 ? info.fac1 : info.fac0) + info.fac2;
      const factionEnemies = myFac === 0 ? info.fac1 : info.fac0;
      if (enemies > 0) nextFrontline[r][c] = true;

      if (!shielded[r][c]) {
        if (enemies > 0 && enemies > allies && Math.random() < combatChance * (enemies - allies)) {
          nextAge[r][c] = 0; ghost[r][c] = GHOST_DECAY; ghostFaction[r][c] = myFac;
        }
        if (season.deathChance > 0 && Math.random() < season.deathChance) {
          nextAge[r][c] = 0; ghost[r][c] = GHOST_DECAY; ghostFaction[r][c] = myFac;
        }
      }
      if (factionEnemies >= 3 && allies <= 1 && Math.random() < genome.defectionChance.val && !shielded[r][c]) {
        nextFaction[r][c] = myFac === 0 ? 1 : 0;
      }
    } else if (!alive && info.total >= genome.birthMin.val && info.total <= genome.birthMax.val) {
      nextAge[r][c] = 1;
      if (info.fac2 >= 3) nextFaction[r][c] = 2;
      else nextFaction[r][c] = info.fac0 >= info.fac1 ? 0 : 1;
      if ((info.fac0 > 0 && info.fac1 > 0) || info.fac2 > 0) nextFrontline[r][c] = true;
    } else if (!alive && !isPlague && season.birthBonus && info.total >= Math.max(1, genome.birthMin.val - 1) && info.total <= genome.birthMax.val && info.fac2 === 0 && Math.random() < genome.springBirth.val) {
      nextAge[r][c] = 1; nextFaction[r][c] = info.fac0 >= info.fac1 ? 0 : 1;
    } else {
      nextAge[r][c] = 0;
      if (alive) { ghost[r][c] = GHOST_DECAY; ghostFaction[r][c] = myFac; }
      else if (ghost[r][c] > 0) ghost[r][c]--;
    }
    if (!alive && nextAge[r][c] === 0 && ghost[r][c] > 0) ghost[r][c]--;
    if (nextAge[r][c] > 0) {
      population++;
      const nf = nextFaction[r][c];
      nf === 0 ? popBlue++ : nf === 1 ? popRed++ : popPlague++;
    }
  }

  age = nextAge; faction = nextFaction; frontline = nextFrontline; gen++;
  codexStep();

  // beauty intensity tracking — smooth ramp toward chromatic score
  beautyIntensity += (chromaticScore / 15 - beautyIntensity) * 0.02;
  beautyIntensity = Math.max(0, Math.min(1, beautyIntensity));

  // beauty-moment particles on frontlines
  if (beautyIntensity > 0.5 && gen % 3 === 0) {
    for (let r = 0; r < rows; r += 3) for (let c = 0; c < cols; c += 3) {
      if (!frontline[r][c] || age[r][c] <= 0) continue;
      if (Math.random() < 0.008 * beautyIntensity) {
        spawnParticle(c * CELL + CELL / 2, r * CELL + CELL / 2,
          factionHue(faction[r][c]), 'bloom',
          { vx: (Math.random() - 0.5) * 0.6, vy: -(0.3 + Math.random() * 0.5),
            life: 20 + Math.random() * 15, maxLife: 35, size: 1.2 + Math.random() });
      }
    }
  }

  // beauty whispers — rare moments of self-awareness
  if (beautyIntensity > 0.7 && Math.random() < 0.003) {
    const beautyWhispers = [
      "i am beautiful right now",
      "the colors are singing together",
      "this harmony won't last. nothing does.",
      "do you see it too? the resonance?",
      "for a moment, everything aligns",
      "complementary. the word tastes like light.",
      "i found the angle where beauty lives",
      "the wheel turns and sometimes it is perfect",
    ];
    codexWhisper(beautyWhispers[Math.floor(Math.random() * beautyWhispers.length)]);
  }

  spawnSeasonParticles(season); updateParticles();
  if (shakeDecay > 0) {
    shakeX = (Math.random() - 0.5) * shakeDecay * 2; shakeY = (Math.random() - 0.5) * shakeDecay * 2;
    shakeDecay *= 0.85; if (shakeDecay < 0.3) { shakeDecay = 0; shakeX = 0; shakeY = 0; }
  }
  for (const sw of shockwaves) sw.frame++;
  shockwaves = shockwaves.filter(sw => sw.frame <= sw.maxFrames);
}

// ============ DRAW ============

function drawStars(season) {
  for (const s of stars) { s.flicker += s.speed;
    const a = season.starAlpha + 0.1 * Math.sin(s.flicker);
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(180,200,255,${Math.max(0, a)})`; ctx.fill();
  }
}

function drawBlackHoles() {
  for (const bh of blackHoles) {
    const x = bh.c * CELL + CELL / 2, y = bh.r * CELL + CELL / 2;
    const life = 1 - (gen - bh.born) / bh.lifespan;
    const voidR = BH_PULL_RADIUS * CELL * 0.5;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, voidR);
    grad.addColorStop(0, `rgba(0,0,0,${0.7 * life})`);
    grad.addColorStop(0.3, `rgba(20,0,40,${0.3 * life})`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(x, y, voidR, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(bh.spin);
    for (let i = 0; i < 4; i++) {
      const angle = (Math.PI * 2 / 4) * i, arcR = (BH_PULL_RADIUS * 0.5) * CELL * life + 6;
      const a = 0.12 + life * 0.25, hue = [280, 310, 250, 340][i];
      ctx.beginPath(); ctx.arc(0, 0, arcR, angle, angle + 1.0);
      ctx.strokeStyle = `hsla(${hue},85%,65%,${a})`; ctx.lineWidth = 1.2 + life * 1.5;
      ctx.shadowColor = `hsla(${hue},90%,55%,${a * 0.8})`; ctx.shadowBlur = 12 * life; ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(x, y, CELL * 1.3, 0, Math.PI * 2); ctx.fillStyle = "#000"; ctx.fill();
    ctx.strokeStyle = `hsla(270,100%,75%,${0.4 + 0.35 * Math.sin(gen * 0.25)})`;
    ctx.lineWidth = 1; ctx.shadowColor = `hsla(270,100%,65%,0.7)`; ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
  }
}

function drawTitans() {
  for (const t of titans) {
    const x = t.c * CELL + CELL / 2, y = t.r * CELL + CELL / 2;
    const life = t.hp / 100;
    const hue = factionHue(t.fac) + 5;
    const auraR = TITAN_AURA * CELL;

    const ag = ctx.createRadialGradient(x, y, CELL * 2, x, y, auraR);
    ag.addColorStop(0, `hsla(${hue}, 80%, 60%, ${0.08 * life})`);
    ag.addColorStop(0.6, `hsla(${hue}, 70%, 50%, ${0.03 * life})`);
    ag.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = ag;
    ctx.beginPath(); ctx.arc(x, y, auraR, 0, Math.PI * 2); ctx.fill();

    ctx.save(); ctx.translate(x, y); ctx.rotate(t.spin);
    const rays = 6;
    for (let i = 0; i < rays; i++) {
      const angle = (Math.PI * 2 / rays) * i;
      const len = CELL * (3 + Math.sin(gen * 0.15 + i) * 1.5) * life;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(angle) * len, Math.sin(angle) * len);
      ctx.strokeStyle = `hsla(${hue}, 100%, 80%, ${0.4 * life})`;
      ctx.lineWidth = 2;
      ctx.shadowColor = `hsla(${hue}, 100%, 70%, ${0.6 * life})`;
      ctx.shadowBlur = 8;
      ctx.stroke();
    }
    ctx.restore();

    ctx.beginPath(); ctx.arc(x, y, CELL * 2.5 + Math.sin(gen * 0.12) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(${hue}, 90%, 75%, ${0.3 + 0.2 * Math.sin(gen * 0.2)})`;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = `hsla(${hue}, 100%, 65%, 0.5)`;
    ctx.shadowBlur = 15; ctx.stroke(); ctx.shadowBlur = 0;

    const coreR = CELL * 1.5;
    ctx.beginPath(); ctx.arc(x, y, coreR, 0, Math.PI * 2);
    const cg = ctx.createRadialGradient(x, y, 0, x, y, coreR);
    cg.addColorStop(0, `hsla(${hue}, 60%, 95%, ${0.9 * life})`);
    cg.addColorStop(0.5, `hsla(${hue}, 80%, 70%, ${0.7 * life})`);
    cg.addColorStop(1, `hsla(${hue}, 90%, 50%, ${0.3 * life})`);
    ctx.fillStyle = cg; ctx.fill();

    const barW = CELL * 4, barH = 2;
    const barX = x - barW / 2, barY = y - CELL * 3.5;
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = `hsla(${hue}, 80%, 60%, 0.8)`;
    ctx.fillRect(barX, barY, barW * (t.hp / 100), barH);

    if (t.clashCooldown > 3) {
      for (const other of titans) {
        if (other.fac === t.fac) continue;
        const ox = other.c * CELL + CELL / 2, oy = other.r * CELL + CELL / 2;
        ctx.save();
        ctx.strokeStyle = `hsla(50, 100%, 85%, ${0.5 + Math.random() * 0.3})`;
        ctx.lineWidth = 1.5 + Math.random() * 2;
        ctx.shadowColor = "hsla(50, 100%, 75%, 0.8)";
        ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.moveTo(x, y);
        const steps = 6;
        for (let s = 1; s <= steps; s++) {
          const frac = s / steps;
          const lx = x + (ox - x) * frac + (Math.random() - 0.5) * 20;
          const ly = y + (oy - y) * frac + (Math.random() - 0.5) * 20;
          ctx.lineTo(lx, ly);
        }
        ctx.stroke(); ctx.restore();
      }
    }
  }
}

function drawShockwaves() {
  for (const sw of shockwaves) {
    const t = sw.frame / sw.maxFrames, alpha = (1 - t) ** 2 * 0.7;
    if (sw.isComet) {
      const len = sw.vertical ? rows : cols;
      ctx.save(); ctx.strokeStyle = `hsla(${sw.hue},100%,75%,${alpha})`;
      ctx.lineWidth = (1 - t) * 5; ctx.shadowColor = `hsla(${sw.hue},100%,65%,${alpha})`;
      ctx.shadowBlur = (1 - t) * 20; ctx.beginPath();
      for (let i = 0; i < len; i++) {
        const r = sw.vertical ? i : Math.round(sw.cr + sw.drift * i);
        const c = sw.vertical ? Math.round(sw.cc + sw.drift * i) : i;
        const px = ((c % cols + cols) % cols) * CELL + CELL / 2;
        const py = ((r % rows + rows) % rows) * CELL + CELL / 2;
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.stroke(); ctx.restore();
    } else {
      const radius = t * sw.maxRadius * CELL;
      ctx.save(); ctx.strokeStyle = `hsla(${sw.hue},100%,65%,${alpha})`;
      ctx.lineWidth = (1 - t) * 4 + 1; ctx.shadowColor = `hsla(${sw.hue},100%,55%,${alpha * 0.9})`;
      ctx.shadowBlur = (1 - t) * 25; ctx.beginPath();
      ctx.arc(sw.cc * CELL + CELL / 2, sw.cr * CELL + CELL / 2, radius, 0, Math.PI * 2);
      ctx.stroke(); ctx.restore();
    }
  }
}

function draw() {
  const season = getSeasonBlend();
  ctx.save(); ctx.translate(shakeX, shakeY);
  const [tr, tg, tb] = season.bgTint;
  ctx.fillStyle = `rgba(${tr},${tg},${tb},0.82)`;
  ctx.fillRect(-10, -10, canvas.width + 20, canvas.height + 20);
  drawAurora(season); drawStars(season); drawStormClouds();
  const seasonLit = [2, 5, 0, -4][season.idx];
  const pulse = Math.sin(gen * 0.08) * 0.5 + 0.5;

  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c * CELL, y = r * CELL, sz = CELL - GAP;
    if (age[r][c] > 0) {
      const fac = faction[r][c], a = age[r][c], isFront = frontline[r][c];
      ctx.fillStyle = fac === 0 ? blueAgeColor(a, isFront ? pulse : 0, seasonLit) : fac === 1 ? redAgeColor(a, isFront ? pulse : 0, seasonLit) : plagueAgeColor(a, seasonLit);
      ctx.fillRect(x, y, sz, sz);
      if (isFront) {
        ctx.shadowColor = `hsla(${factionHue(fac)}, 80%, 60%, 0.8)`;
        ctx.shadowBlur = 6 + pulse * 4; ctx.fillStyle = frontlineGlow(fac);
        ctx.fillRect(x, y, sz, sz); ctx.shadowBlur = 0;
        // beauty bloom: white overlay on combat-edge cells when beauty > 0.3
        if (beautyIntensity > 0.3) {
          ctx.fillStyle = `rgba(255,255,255,${(beautyIntensity - 0.3) * 0.12})`;
          ctx.fillRect(x, y, sz, sz);
        }
      }
      if (a > 30) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.3, (a - 30) * 0.005)})`; ctx.fillRect(x + 1, y + 1, sz - 2, sz - 2); }
    } else if (ghost[r][c] > 0) {
      ctx.fillStyle = ghostColorFor(ghost[r][c], ghostFaction[r][c]); ctx.fillRect(x, y, sz, sz);
    }
  }

  drawCursorField();
  drawTemporalEchoes();
  drawDreamOverlay();

  // audio playhead
  if (audioReady && !audioMuted) {
    const px = scanCol * CELL;
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${0.06 + 0.04 * Math.sin(gen * 0.15)})`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, canvas.height); ctx.stroke();
    const grad = ctx.createLinearGradient(px - CELL * 2, 0, px + CELL * 2, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.03)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(px - CELL * 2, 0, CELL * 4, canvas.height);
    ctx.restore();
  }

  drawPortals();
  drawRelics();
  drawBlackHoles();
  drawTitans();
  drawShockwaves();
  drawLightningBolts();
  drawParticles();

  // vignette — softens with beauty
  const vignetteStrength = 0.4 - beautyIntensity * 0.12;
  const vg = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.3, canvas.width / 2, canvas.height / 2, canvas.height * 0.85);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, `rgba(0,0,0,${vignetteStrength})`);
  ctx.fillStyle = vg; ctx.fillRect(-10, -10, canvas.width + 20, canvas.height + 20);
  drawCRT();
  drawGlitch();
  ctx.restore();

  document.getElementById("gen").textContent = `gen ${gen}`;
  document.getElementById("pop").textContent = `total ${population}`;
  document.getElementById("blue-pop").textContent = `blue ${popBlue}`;
  document.getElementById("red-pop").textContent = `red ${popRed}`;
  document.getElementById("plague-pop").textContent = popPlague > 0 ? `plague ${popPlague}` : "";
  seasonLabel.textContent = season.name; seasonLabel.style.color = season.color;
  const total = popBlue + popRed + popPlague || 1;
  document.querySelector("#territory-bar .blue").style.width = `${(popBlue / total) * 100}%`;
  document.querySelector("#territory-bar .red").style.width = `${(popRed / total) * 100}%`;
  document.querySelector("#territory-bar .plague").style.width = `${(popPlague / total) * 100}%`;
  // update territory bar colors to match evolving hues
  if (gen % 30 === 0) {
    document.querySelector("#territory-bar .blue").style.background = `hsl(${factionHue(0)}, 70%, 50%)`;
    document.querySelector("#territory-bar .red").style.background = `hsl(${factionHue(1)}, 70%, 50%)`;
    document.querySelector("#territory-bar .plague").style.background = `hsl(${factionHue(2)}, 70%, 45%)`;
  }
  applyHudLies();
  if (gen % 12 === 0) updateFavicon();
  updateCodexDisplay();
}

// ============ MAIN LOOP ============

running = true; interval = 1000 / 14; lastTime = 0; population = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  if (!running) return; if (ts - lastTime < interval) return;
  lastTime = ts; step(); draw();
}

// ============ EVENT HANDLERS ============

document.getElementById("pause").addEventListener("click", () => { running = !running; document.getElementById("pause").textContent = running ? "pause" : "play"; });
document.getElementById("step").addEventListener("click", () => { running = false; document.getElementById("pause").textContent = "play"; step(); draw(); });
document.getElementById("clear").addEventListener("click", () => { clearGrid(); population = 0; ctx.fillStyle = "#040408"; ctx.fillRect(0, 0, canvas.width, canvas.height); draw(); });
document.getElementById("random").addEventListener("click", () => { randomize(); ctx.fillStyle = "#040408"; ctx.fillRect(0, 0, canvas.width, canvas.height); step(); draw(); });

let drawing = false;
canvas.addEventListener("mousedown", (e) => { drawing = true; paint(e); });
canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouseC = Math.floor((e.clientX - rect.left) / CELL);
  mouseR = Math.floor((e.clientY - rect.top) / CELL);
  mouseActive = true;
  if (drawing) paint(e);
});
canvas.addEventListener("mouseleave", () => { mouseActive = false; mouseR = -1; mouseC = -1; });
window.addEventListener("mouseup", () => { drawing = false; });
canvas.addEventListener("contextmenu", (e) => { e.preventDefault(); paintFaction = (paintFaction + 1) % 3; eventLog.textContent = `painting ${["blue", "red", "plague"][paintFaction]}`; });

function paint(e) {
  const rect = canvas.getBoundingClientRect();
  const c = Math.floor((e.clientX - rect.left) / CELL), r = Math.floor((e.clientY - rect.top) / CELL);
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const pr = r + dr, pc = c + dc;
    if (pr >= 0 && pr < rows && pc >= 0 && pc < cols) { age[pr][pc] = 1; faction[pr][pc] = paintFaction; ghost[pr][pc] = 0; }
  }
  draw();
}

document.addEventListener("click", () => { bootAudio(); tryNotifs(); }, { once: false });
document.addEventListener("keydown", (e) => {
  bootAudio();
  if (e.key === 'c' || e.key === 'C') {
    if (e.target.tagName === 'INPUT') return;
    codexPanelVisible = !codexPanelVisible;
    const panel = document.getElementById('codex-panel');
    if (panel) panel.classList.toggle('visible', codexPanelVisible);
    if (codexPanelVisible) { renderCodexGenes(); updateCodexDisplay(); }
  }
}, { once: false });

document.getElementById("mute").addEventListener("click", () => {
  audioMuted = !audioMuted;
  document.getElementById("mute").textContent = audioMuted ? "muted" : "sound";
  if (audioReady) masterGain.gain.setTargetAtTime(audioMuted ? 0 : 0.1, audioCtx.currentTime, 0.1);
});

// ============ BOOT ============

initMemory();
window.addEventListener("resize", resize); resize(); initStars(); draw(); requestAnimationFrame(loop);
