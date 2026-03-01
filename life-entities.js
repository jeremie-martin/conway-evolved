// ============ THE PLAGUE ============
// Faction 2: a necromantic blight that consumes both kingdoms.

function spawnPlague() {
  const cr = Math.floor(Math.random() * rows), cc = Math.floor(Math.random() * cols);
  const R = randRange(PLAGUE_RADIUS[0], PLAGUE_RADIUS[1]);
  for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) {
    if (dr * dr + dc * dc > R * R) continue;
    const r = (cr + dr + rows) % rows, c = (cc + dc + cols) % cols;
    if (Math.random() < 0.35) {
      age[r][c] = 1;
      faction[r][c] = 2;
      ghost[r][c] = 0;
    }
  }
  addShockwave(cr, cc, R + 15, 35, 130);
  addShake(5);
  eventLog.textContent = `THE PLAGUE EMERGES`;
  plagueActive = true;
  nextPlague = scheduleNext(PLAGUE_INTERVAL);
}

function plagueSpread(season) {
  const spreadMult = season.idx === 0 ? PLAGUE_SPRING_MULT : season.idx === 3 ? 0.5 : 1.0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (age[r][c] <= 0 || faction[r][c] !== 2) continue;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = (r + dr + rows) % rows, nc = (c + dc + cols) % cols;
      if (age[nr][nc] > 0 && faction[nr][nc] !== 2) {
        if (Math.random() < genome.plagueSpread.val * spreadMult) {
          faction[nr][nc] = 2;
          age[nr][nc] = 1;
        }
      }
    }
    if (Math.random() < 0.008) {
      spawnParticle(c * CELL + CELL / 2, r * CELL + CELL / 2,
        110 + Math.random() * 30, 'bloom',
        { vx: (Math.random() - 0.5) * 1.5, vy: -(0.5 + Math.random()) });
    }
  }
}

function plagueDecay() {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (age[r][c] > genome.plagueLifespan.val && faction[r][c] === 2) {
      ghost[r][c] = GHOST_DECAY;
      ghostFaction[r][c] = 2;
      age[r][c] = 0;
    }
  }
}

// ============ TITANS ============

function spawnTitan() {
  const fac = Math.random() < 0.5 ? 0 : 1;
  if (titans.some(t => t.fac === fac)) {
    const other = 1 - fac;
    if (titans.some(t => t.fac === other)) { nextTitan = scheduleNext(TITAN_INTERVAL); return; }
    return spawnTitanFor(other);
  }
  spawnTitanFor(fac);
}

function spawnTitanFor(fac) {
  let bestR = Math.floor(Math.random() * rows), bestC = Math.floor(Math.random() * cols);
  let bestScore = -1;
  for (let attempt = 0; attempt < 20; attempt++) {
    const tr = Math.floor(Math.random() * rows), tc = Math.floor(Math.random() * cols);
    let score = 0;
    for (let dr = -5; dr <= 5; dr++) {
      for (let dc = -5; dc <= 5; dc++) {
        const r = (tr + dr + rows) % rows, c = (tc + dc + cols) % cols;
        if (age[r][c] > 0 && faction[r][c] === fac) score++;
      }
    }
    if (score > bestScore) { bestScore = score; bestR = tr; bestC = tc; }
  }

  const t = {
    fac,
    r: bestR, c: bestC,
    born: gen,
    lifespan: randRange(TITAN_LIFESPAN[0], TITAN_LIFESPAN[1]),
    hp: 100,
    kills: 0,
    spin: 0,
    clashCooldown: 0,
  };
  titans.push(t);
  addShake(4);
  const name = fac === 0 ? "BLUE" : "RED";
  eventLog.textContent = `${name} TITAN RISES`;
  nextTitan = scheduleNext(TITAN_INTERVAL);
}

function titanStep() {
  for (const t of titans) {
    t.spin += 0.1;
    if (t.clashCooldown > 0) t.clashCooldown--;

    // seek: drift toward enemies + enemy relics
    let ex = 0, ey = 0, eCount = 0;
    const scanR = 20;
    const tr = Math.round(t.r), tc = Math.round(t.c);
    for (let dr = -scanR; dr <= scanR; dr += 2) {
      for (let dc = -scanR; dc <= scanR; dc += 2) {
        const r = (tr + dr + rows) % rows, c = (tc + dc + cols) % cols;
        if (age[r][c] > 0 && faction[r][c] !== t.fac) {
          ex += dr; ey += dc; eCount++;
        }
      }
    }
    for (const rel of relics) {
      if (rel.fac !== t.fac) {
        const rdr = rel.r - t.r, rdc = rel.c - t.c;
        const rdist = Math.sqrt(rdr * rdr + rdc * rdc);
        if (rdist < 40) { ex += rdr * 8; ey += rdc * 8; eCount += 8; }
      }
    }
    if (eCount > 0) {
      const dx = ex / eCount, dy = ey / eCount;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      t.r = (t.r + (dx / dist) * TITAN_SPEED + rows) % rows;
      t.c = (t.c + (dy / dist) * TITAN_SPEED + cols) % cols;
    }

    const br = Math.round(t.r), bc = Math.round(t.c);

    // aura effects
    for (let dr = -TITAN_AURA; dr <= TITAN_AURA; dr++) {
      for (let dc = -TITAN_AURA; dc <= TITAN_AURA; dc++) {
        if (dr * dr + dc * dc > TITAN_AURA * TITAN_AURA) continue;
        const r = (br + dr + rows) % rows, c = (bc + dc + cols) % cols;
        if (age[r][c] <= 0) continue;

        if (faction[r][c] === t.fac) {
          if (gen % 5 === 0 && age[r][c] < 50) age[r][c] += 1;
        } else {
          const d2 = dr * dr + dc * dc;
          const chance = 0.02 * (1 - d2 / (TITAN_AURA * TITAN_AURA));
          if (Math.random() < chance) {
            ghost[r][c] = GHOST_DECAY;
            ghostFaction[r][c] = faction[r][c];
            age[r][c] = 0;
            t.kills++;
          }
        }
      }
    }

    // seed life around titan
    if (gen % 4 === 0) {
      for (let i = 0; i < 3; i++) {
        const dr = Math.round((Math.random() - 0.5) * TITAN_AURA * 1.5);
        const dc = Math.round((Math.random() - 0.5) * TITAN_AURA * 1.5);
        const r = (br + dr + rows) % rows, c = (bc + dc + cols) % cols;
        if (age[r][c] === 0 && ghost[r][c] === 0) {
          age[r][c] = 1;
          faction[r][c] = t.fac;
        }
      }
    }

    // titans smash nearby enemy relics
    for (const rel of relics) {
      if (rel.fac === t.fac) continue;
      const rdr = rel.r - br, rdc = rel.c - bc;
      if (rdr * rdr + rdc * rdc < TITAN_AURA * TITAN_AURA) {
        rel.hp -= 1.5;
      }
    }

    // natural decay
    const titanAge = gen - t.born;
    if (titanAge > t.lifespan) t.hp -= 2;
    if (t.hp <= 0) t.hp = 0;
  }

  // titan vs titan clash
  for (let i = 0; i < titans.length; i++) {
    for (let j = i + 1; j < titans.length; j++) {
      const a = titans[i], b = titans[j];
      if (a.fac === b.fac) continue;
      const dr = a.r - b.r, dc = a.c - b.c;
      const dist = Math.sqrt(dr * dr + dc * dc);
      if (dist < TITAN_AURA * 1.5) {
        if (a.clashCooldown <= 0 && b.clashCooldown <= 0) {
          a.hp -= 8 + Math.random() * 5;
          b.hp -= 8 + Math.random() * 5;
          a.clashCooldown = 6;
          b.clashCooldown = 6;
          addShake(5);

          const mx = (a.c + b.c) / 2 * CELL, my = (a.r + b.r) / 2 * CELL;
          for (let k = 0; k < 8; k++) {
            spawnParticle(mx + (Math.random() - 0.5) * dist * CELL,
              my + (Math.random() - 0.5) * dist * CELL,
              50 + Math.random() * 20, 'spark',
              { vx: (Math.random()-0.5)*3, vy: (Math.random()-0.5)*3,
                life: 15+Math.random()*15, maxLife: 30, size: 2+Math.random()*3 });
          }

          const midR = Math.round((a.r + b.r) / 2);
          const midC = Math.round((a.c + b.c) / 2);
          for (let ddr = -3; ddr <= 3; ddr++) {
            for (let ddc = -3; ddc <= 3; ddc++) {
              const r = (midR + ddr + rows) % rows, c = (midC + ddc + cols) % cols;
              if (age[r][c] > 0) {
                ghost[r][c] = GHOST_DECAY;
                ghostFaction[r][c] = faction[r][c];
                age[r][c] = 0;
              }
            }
          }
        }
      }
    }
  }

  // remove dead titans
  titans = titans.filter(t => {
    if (t.hp <= 0) {
      const br = Math.round(t.r), bc = Math.round(t.c);
      for (let dr = -10; dr <= 10; dr++) {
        for (let dc = -10; dc <= 10; dc++) {
          const d2 = dr * dr + dc * dc;
          if (d2 > 100) continue;
          const r = (br + dr + rows) % rows, c = (bc + dc + cols) % cols;
          if (d2 < 9) {
            if (age[r][c] > 0) { ghost[r][c] = GHOST_DECAY; ghostFaction[r][c] = faction[r][c]; }
            age[r][c] = 0;
          } else if (Math.random() < 0.5) {
            if (age[r][c] === 0) { age[r][c] = 1; faction[r][c] = t.fac; }
          }
        }
      }
      addShockwave(br, bc, 25, 40, t.fac === 0 ? 220 : 10);
      addShake(10);
      for (let k = 0; k < 20; k++) {
        spawnParticle(bc * CELL, br * CELL, t.fac === 0 ? 220 : 10, 'spark',
          { vx: (Math.random()-0.5)*5, vy: (Math.random()-0.5)*5,
            life: 30+Math.random()*30, maxLife: 60, size: 2+Math.random()*3 });
      }
      const name = t.fac === 0 ? "BLUE" : "RED";
      eventLog.textContent = `${name} TITAN FALLS [${t.kills} slain]`;
      return false;
    }
    return true;
  });
}

// ============ PARTICLES ============

function spawnSeasonParticles(season) {
  if (season.idx === 0 && Math.random() < 0.3) {
    spawnParticle(Math.random() * canvas.width, canvas.height + 5,
      Math.random() < 0.5 ? 120 : 330, 'bloom',
      { vx: (Math.random()-0.5)*0.6, vy: -(0.5+Math.random()*1.2),
        life: 60+Math.random()*40, maxLife: 100, size: 1.5+Math.random()*2 });
  }
  if (season.idx === 2 && Math.random() < 0.25) {
    spawnParticle(Math.random() * canvas.width, -5, 15 + Math.random() * 30, 'leaf',
      { vx: 0.3+Math.random()*0.8, vy: 0.4+Math.random()*0.6,
        life: 100+Math.random()*60, maxLife: 160, size: 2+Math.random()*2,
        wobble: Math.random()*Math.PI*2 });
  }
  if (season.idx === 3 && Math.random() < 0.4) {
    spawnParticle(Math.random() * canvas.width, -5, 210, 'snow',
      { vx: (Math.random()-0.5)*0.4, vy: 0.3+Math.random()*0.5,
        life: 120+Math.random()*80, maxLife: 200, size: 1+Math.random()*2.5,
        wobble: Math.random()*Math.PI*2 });
  }
}

function updateParticles() {
  for (const p of particles) {
    p.life--;
    p.x += p.vx; p.y += p.vy;
    if (p.type === "leaf") { p.wobble += 0.05; p.vx = 0.5 + Math.sin(p.wobble) * 0.6; }
    if (p.type === "snow") { p.wobble += 0.03; p.vx = Math.sin(p.wobble) * 0.4; }
    if (p.type === "spark") { p.vx *= 0.92; p.vy *= 0.92; }
  }
  particles = particles.filter(p => p.life > 0 && p.y < canvas.height + 10 && p.y > -20);
}

function drawParticles() {
  for (const p of particles) {
    const t = p.life / p.maxLife;
    const alpha = t < 0.3 ? t / 0.3 : t > 0.7 ? (1 - t) / 0.3 : 1;
    const a = Math.min(1, alpha) * 0.7;

    if (p.type === "bloom") {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${p.hue}, 80%, 70%, ${a})`;
      ctx.shadowColor = `hsla(${p.hue}, 80%, 60%, ${a * 0.5})`; ctx.shadowBlur = 4;
      ctx.fill(); ctx.shadowBlur = 0;
    } else if (p.type === "leaf") {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.wobble * 2);
      ctx.fillStyle = `hsla(${p.hue}, 75%, 50%, ${a})`;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.restore();
    } else if (p.type === "snow") {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(200, 220, 255, ${a * 0.6})`; ctx.fill();
    } else if (p.type === "spark") {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * t, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${p.hue}, 100%, 80%, ${a})`;
      ctx.shadowColor = `hsla(${p.hue}, 100%, 70%, ${a * 0.8})`; ctx.shadowBlur = 6;
      ctx.fill(); ctx.shadowBlur = 0;
    }
  }
}

// ============ AURORA ============

function drawAurora(season) {
  if (season.idx !== 3 && !(season.idx === 2 && season.progress > 0.85)) return;
  const intensity = season.idx === 3 ? Math.min(1, season.progress * 2) : (season.progress - 0.85) / 0.15 * 0.3;
  ctx.save(); ctx.globalAlpha = intensity * 0.12;
  const w = canvas.width, bandH = canvas.height * 0.3;
  for (let band = 0; band < 3; band++) {
    const hue = [140, 180, 280][band], yBase = 20 + band * 30;
    ctx.beginPath(); ctx.moveTo(0, yBase);
    for (let x = 0; x <= w; x += 8) {
      const wave = Math.sin(x * 0.005 + gen * 0.02 + band * 1.5) * 25 + Math.sin(x * 0.012 + gen * 0.035 + band) * 15;
      ctx.lineTo(x, yBase + wave);
    }
    ctx.lineTo(w, yBase + bandH); ctx.lineTo(0, yBase + bandH); ctx.closePath();
    const grad = ctx.createLinearGradient(0, yBase, 0, yBase + bandH);
    grad.addColorStop(0, `hsla(${hue}, 80%, 60%, 0.8)`);
    grad.addColorStop(0.4, `hsla(${hue}, 70%, 50%, 0.3)`);
    grad.addColorStop(1, `hsla(${hue}, 60%, 40%, 0)`);
    ctx.fillStyle = grad; ctx.fill();
  }
  ctx.restore();
}

// ============ ANCIENT RELICS ============

function spawnRelic() {
  if (relics.length >= RELIC_MAX) { nextRelic = scheduleNext(RELIC_INTERVAL); return; }
  const type = RELIC_TYPES[Math.floor(Math.random() * RELIC_TYPES.length)];
  const r = Math.floor(Math.random() * rows), c = Math.floor(Math.random() * cols);

  let f0 = 0, f1 = 0;
  for (let dr = -5; dr <= 5; dr++) for (let dc = -5; dc <= 5; dc++) {
    const nr = (r + dr + rows) % rows, nc = (c + dc + cols) % cols;
    if (age[nr][nc] > 0) { faction[nr][nc] === 0 ? f0++ : f1++; }
  }
  const fac = f0 >= f1 ? 0 : 1;

  relics.push({
    type, r, c, fac, hp: RELIC_HP, maxHp: RELIC_HP,
    born: gen, pulse: Math.random() * Math.PI * 2,
  });

  for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
    if (dr * dr + dc * dc > 4) continue;
    const nr = (r + dr + rows) % rows, nc = (c + dc + cols) % cols;
    if (age[nr][nc] > 0) { ghost[nr][nc] = GHOST_DECAY; ghostFaction[nr][nc] = faction[nr][nc]; }
    age[nr][nc] = 0;
  }
  addShockwave(r, c, RELIC_AURA + 5, 30, type.hue);
  addShake(6);
  eventLog.textContent = `${type.name} DESCENDS`;
  nextRelic = scheduleNext(RELIC_INTERVAL);
}

function applyRelics() {
  for (const rel of relics) {
    rel.pulse += 0.07;
    const R = RELIC_AURA;

    let enemyCount = 0;
    for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) {
      if (dr * dr + dc * dc > R * R) continue;
      const nr = (rel.r + dr + rows) % rows, nc = (rel.c + dc + cols) % cols;
      if (age[nr][nc] > 0 && faction[nr][nc] !== rel.fac && faction[nr][nc] !== 2) enemyCount++;
    }
    if (enemyCount > 5) rel.hp -= 0.3 * (enemyCount / 10);

    if (gen % 4 !== 0) continue;

    for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) {
      const d2 = dr * dr + dc * dc;
      if (d2 > R * R) continue;
      const nr = (rel.r + dr + rows) % rows, nc = (rel.c + dc + cols) % cols;
      const proximity = 1 - Math.sqrt(d2) / R;

      if (rel.type.name === "WELLSPRING") {
        if (age[nr][nc] === 0 && ghost[nr][nc] === 0 && Math.random() < 0.04 * proximity) {
          age[nr][nc] = 1;
          faction[nr][nc] = Math.random() < 0.65 ? rel.fac : (1 - rel.fac);
        }
      } else if (rel.type.name === "MONOLITH") {
        if (age[nr][nc] > 0 && faction[nr][nc] === rel.fac && age[nr][nc] < 50) {
          age[nr][nc] += Math.ceil(2 * proximity);
        }
      } else if (rel.type.name === "VOID SHARD") {
        if (age[nr][nc] > 0 && Math.random() < 0.025 * proximity) {
          ghost[nr][nc] = GHOST_DECAY; ghostFaction[nr][nc] = faction[nr][nc];
          age[nr][nc] = 0;
        }
      } else if (rel.type.name === "WAR DRUM") {
        if (age[nr][nc] > 0 && faction[nr][nc] !== rel.fac && faction[nr][nc] !== 2) {
          if (Math.random() < 0.015 * proximity) {
            ghost[nr][nc] = GHOST_DECAY; ghostFaction[nr][nc] = faction[nr][nc];
            age[nr][nc] = 0;
          }
        }
        if (age[nr][nc] === 0 && ghost[nr][nc] === 0 && Math.random() < 0.01 * proximity) {
          age[nr][nc] = 1; faction[nr][nc] = rel.fac;
        }
      }
    }

    if (Math.random() < 0.3) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * R * CELL * 0.5;
      spawnParticle(
        rel.c * CELL + CELL / 2 + Math.cos(angle) * dist,
        rel.r * CELL + CELL / 2 + Math.sin(angle) * dist,
        rel.type.hue, 'bloom',
        { vx: Math.cos(angle)*0.3, vy: -0.5-Math.random()*0.5,
          life: 25+Math.random()*20, maxLife: 45, size: 1.5+Math.random() });
    }
  }

  relics = relics.filter(rel => {
    if (rel.hp <= 0) {
      const R = RELIC_AURA + 5;
      for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) {
        const d2 = dr * dr + dc * dc;
        if (d2 > R * R) continue;
        const nr = (rel.r + dr + rows) % rows, nc = (rel.c + dc + cols) % cols;
        if (d2 < 16) {
          if (age[nr][nc] > 0) { ghost[nr][nc] = GHOST_DECAY; ghostFaction[nr][nc] = faction[nr][nc]; }
          age[nr][nc] = 0;
        } else if (Math.random() < 0.4) {
          if (age[nr][nc] === 0) { age[nr][nc] = 1; faction[nr][nc] = rel.fac; }
        }
      }
      addShockwave(rel.r, rel.c, R + 10, 35, rel.type.hue);
      addShake(10);
      for (let k = 0; k < 15; k++) {
        spawnParticle(rel.c * CELL, rel.r * CELL, rel.type.hue, 'spark',
          { vx: (Math.random()-0.5)*5, vy: (Math.random()-0.5)*5,
            life: 25+Math.random()*25, maxLife: 50, size: 2+Math.random()*3 });
      }
      eventLog.textContent = `${rel.type.name} SHATTERED`;
      return false;
    }
    return true;
  });
}

function drawRelics() {
  for (const rel of relics) {
    const x = rel.c * CELL + CELL / 2, y = rel.r * CELL + CELL / 2;
    const life = rel.hp / rel.maxHp;
    const pulse = 0.6 + 0.4 * Math.sin(rel.pulse);
    const hue = rel.type.hue;
    const R = RELIC_AURA * CELL;

    const ag = ctx.createRadialGradient(x, y, CELL * 2, x, y, R);
    ag.addColorStop(0, `hsla(${hue}, 80%, 55%, ${0.1 * life * pulse})`);
    ag.addColorStop(0.5, `hsla(${hue}, 60%, 40%, ${0.04 * life})`);
    ag.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = ag;
    ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();

    ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(${hue}, 70%, 60%, ${0.15 * pulse * life})`;
    ctx.lineWidth = 1; ctx.setLineDash([3, 6]); ctx.stroke(); ctx.setLineDash([]);

    const facHue = rel.fac === 0 ? 220 : 10;

    ctx.save(); ctx.translate(x, y);
    const spin = gen * 0.02;
    ctx.rotate(spin);
    const bodyR = CELL * 2;

    if (rel.type.name === "WELLSPRING") {
      for (let i = 0; i < 3; i++) {
        const rr = bodyR * (0.5 + i * 0.4) + Math.sin(rel.pulse + i) * 2;
        ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2);
        ctx.strokeStyle = `hsla(${hue}, 80%, 70%, ${0.3 * (1 - i * 0.25) * life * pulse})`;
        ctx.lineWidth = 1.5; ctx.stroke();
      }
    } else if (rel.type.name === "MONOLITH") {
      ctx.beginPath();
      ctx.moveTo(0, -bodyR * 1.3);
      ctx.lineTo(-bodyR * 0.6, bodyR * 0.6);
      ctx.lineTo(bodyR * 0.6, bodyR * 0.6);
      ctx.closePath();
      ctx.fillStyle = `hsla(${hue}, 70%, 55%, ${0.5 * life})`;
      ctx.strokeStyle = `hsla(${hue}, 90%, 80%, ${0.6 * pulse * life})`;
      ctx.lineWidth = 1.5; ctx.fill(); ctx.stroke();
    } else if (rel.type.name === "VOID SHARD") {
      ctx.beginPath();
      ctx.moveTo(0, -bodyR); ctx.lineTo(bodyR * 0.7, 0);
      ctx.lineTo(0, bodyR); ctx.lineTo(-bodyR * 0.7, 0);
      ctx.closePath();
      ctx.fillStyle = `hsla(${hue}, 60%, 25%, ${0.6 * life})`;
      ctx.strokeStyle = `hsla(${hue}, 90%, 70%, ${0.5 * pulse * life})`;
      ctx.lineWidth = 1.5; ctx.fill(); ctx.stroke();
    } else if (rel.type.name === "WAR DRUM") {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 / 6) * i - Math.PI / 6;
        const method = i === 0 ? "moveTo" : "lineTo";
        ctx[method](Math.cos(a) * bodyR, Math.sin(a) * bodyR);
      }
      ctx.closePath();
      ctx.fillStyle = `hsla(${facHue}, 70%, 45%, ${0.5 * life})`;
      ctx.strokeStyle = `hsla(${facHue}, 90%, 70%, ${0.5 * pulse * life})`;
      ctx.lineWidth = 1.5; ctx.fill(); ctx.stroke();
    }
    ctx.restore();

    ctx.beginPath(); ctx.arc(x, y, CELL * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = `hsla(${hue}, 60%, 90%, ${0.6 * pulse * life})`;
    ctx.shadowColor = `hsla(${hue}, 100%, 75%, ${0.7 * life})`;
    ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0;

    const barW = CELL * 5, barH = 2;
    const barX = x - barW / 2, barY = y + CELL * 3;
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = `hsla(${hue}, 80%, 60%, 0.8)`;
    ctx.fillRect(barX, barY, barW * life, barH);

    if (life < 0.3 && Math.sin(gen * 0.3) > 0.5) {
      ctx.beginPath(); ctx.arc(x, y, CELL * 3, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${hue}, 90%, 70%, 0.15)`;
      ctx.fill();
    }
  }
}

// ============ LIGHTNING STORMS ============

function spawnStorm() {
  if (storms.length >= STORM_MAX) { nextStorm = scheduleNext(STORM_INTERVAL); return; }
  const R = randRange(STORM_RADIUS[0], STORM_RADIUS[1]);
  storms.push({
    r: Math.random() * rows,
    c: Math.random() * cols,
    dr: (Math.random() - 0.5) * STORM_SPEED * 2,
    dc: (Math.random() - 0.5) * STORM_SPEED * 2 + STORM_SPEED * 0.5,
    radius: R,
    born: gen,
    lifespan: randRange(STORM_LIFESPAN[0], STORM_LIFESPAN[1]),
    rumble: 0,
  });
  addShake(4);
  eventLog.textContent = "STORM APPROACHING";
  nextStorm = scheduleNext(STORM_INTERVAL);
}

function applyStorms(season) {
  const strikeMult = season.idx === 3 ? 3.0 : season.idx === 2 ? 2.0 : season.idx === 0 ? 0.8 : 0.4;

  for (const st of storms) {
    st.r = (st.r + st.dr + rows) % rows;
    st.c = (st.c + st.dc + cols) % cols;
    st.rumble = Math.max(0, st.rumble - 1);

    const life = 1 - (gen - st.born) / st.lifespan;
    const strikeChance = STORM_STRIKE_BASE * strikeMult * life;

    if (Math.random() < strikeChance) {
      const tr = Math.round(st.r + (Math.random() - 0.5) * st.radius);
      const tc = Math.round(st.c + (Math.random() - 0.5) * st.radius);
      const sr = (tr + rows) % rows, sc = (tc + cols) % cols;

      const chain = [];
      let cr = sr, cc = sc;
      const chainLen = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < chainLen; i++) {
        chain.push({ r: cr, c: cc });

        if (age[cr][cc] > 0) {
          const roll = Math.random();
          if (roll < 0.4) {
            ghost[cr][cc] = GHOST_DECAY;
            ghostFaction[cr][cc] = faction[cr][cc];
            age[cr][cc] = 0;
          } else if (roll < 0.7) {
            age[cr][cc] = Math.min(age[cr][cc] + 10, 60);
          } else {
            if (faction[cr][cc] !== 2) faction[cr][cc] = 1 - faction[cr][cc];
          }
        } else {
          if (Math.random() < 0.3) {
            age[cr][cc] = 1;
            faction[cr][cc] = Math.random() < 0.5 ? 0 : 1;
          }
        }

        const jr = cr + Math.round((Math.random() - 0.5) * 4);
        const jc = cc + Math.round((Math.random() - 0.5) * 4);
        cr = (jr + rows) % rows;
        cc = (jc + cols) % cols;
      }

      bolts.push({ chain, frame: 0, maxFrames: 8 + Math.floor(Math.random() * 6), cloudR: st.r, cloudC: st.c });

      st.rumble = 8;
      addShake(2 + chainLen * 0.5);

      for (const link of chain) {
        if (Math.random() < 0.5) {
          spawnParticle(link.c * CELL + CELL / 2, link.r * CELL + CELL / 2,
            55 + Math.random() * 15, 'spark',
            { vx: (Math.random()-0.5)*3, vy: (Math.random()-0.5)*3,
              life: 10+Math.random()*10, maxLife: 20, size: 1.5+Math.random()*2 });
        }
      }
    }
  }

  for (const b of bolts) b.frame++;
  bolts = bolts.filter(b => b.frame < b.maxFrames);

  storms = storms.filter(st => {
    if (gen - st.born >= st.lifespan) {
      eventLog.textContent = "STORM PASSED";
      return false;
    }
    return true;
  });
}

function drawStormClouds() {
  for (const st of storms) {
    const life = 1 - (gen - st.born) / st.lifespan;
    const fade = Math.min(1, life * 5, (1 - life) * 5);
    const x = st.c * CELL, y = st.r * CELL;
    const R = st.radius * CELL;

    const grad = ctx.createRadialGradient(x, y, 0, x, y, R);
    const rumbleFlash = st.rumble > 5 ? 0.15 : 0;
    grad.addColorStop(0, `rgba(${20 + rumbleFlash * 200}, ${15 + rumbleFlash * 180}, ${30 + rumbleFlash * 100}, ${(0.25 + rumbleFlash) * fade})`);
    grad.addColorStop(0.5, `rgba(15, 12, 25, ${0.15 * fade})`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();

    for (let i = 0; i < 3; i++) {
      const bx = x + Math.sin(gen * 0.03 + i * 2.1) * R * 0.3;
      const by = y + Math.cos(gen * 0.025 + i * 1.7) * R * 0.25;
      const bR = R * (0.3 + 0.1 * Math.sin(gen * 0.04 + i));
      const bg = ctx.createRadialGradient(bx, by, 0, bx, by, bR);
      bg.addColorStop(0, `rgba(30, 20, 50, ${0.12 * fade})`);
      bg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(bx, by, bR, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawLightningBolts() {
  for (const b of bolts) {
    const t = b.frame / b.maxFrames;
    const alpha = (1 - t) * (0.7 + Math.random() * 0.3);
    if (b.chain.length < 2) continue;

    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 240, ${alpha * 0.9})`;
    ctx.lineWidth = 2.5 * (1 - t) + 0.5;
    ctx.shadowColor = `rgba(180, 200, 255, ${alpha * 0.8})`;
    ctx.shadowBlur = 15 * (1 - t);

    ctx.beginPath();
    const cloudX = b.cloudC * CELL + CELL / 2;
    const cloudY = b.cloudR * CELL + CELL / 2;
    ctx.moveTo(cloudX, cloudY - 5);

    const firstX = b.chain[0].c * CELL + CELL / 2;
    const firstY = b.chain[0].r * CELL + CELL / 2;
    const segs = 4;
    for (let s = 1; s <= segs; s++) {
      const frac = s / segs;
      ctx.lineTo(
        cloudX + (firstX - cloudX) * frac + (Math.random() - 0.5) * 12,
        cloudY + (firstY - cloudY) * frac + (Math.random() - 0.5) * 8
      );
    }

    for (let i = 1; i < b.chain.length; i++) {
      const px = b.chain[i].c * CELL + CELL / 2 + (Math.random() - 0.5) * 4;
      const py = b.chain[i].r * CELL + CELL / 2 + (Math.random() - 0.5) * 4;
      ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.6})`;
    ctx.lineWidth = 1 * (1 - t) + 0.3;
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.moveTo(cloudX, cloudY - 5);
    for (let i = 0; i < b.chain.length; i++) {
      ctx.lineTo(
        b.chain[i].c * CELL + CELL / 2 + (Math.random() - 0.5) * 3,
        b.chain[i].r * CELL + CELL / 2 + (Math.random() - 0.5) * 3
      );
    }
    ctx.stroke();
    ctx.restore();

    if (t < 0.3) {
      for (const link of b.chain) {
        const lx = link.c * CELL + CELL / 2, ly = link.r * CELL + CELL / 2;
        ctx.beginPath(); ctx.arc(lx, ly, CELL * 1.5 * (1 - t), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(200, 220, 255, ${(1 - t * 3) * 0.3})`;
        ctx.fill();
      }
    }
  }
}

// ============ PORTALS ============

function spawnPortalPair() {
  if (portals.length >= PORTAL_MAX) { nextPortal = scheduleNext(PORTAL_INTERVAL); return; }
  const a = { r: Math.floor(Math.random() * rows), c: Math.floor(Math.random() * cols) };
  let b;
  do {
    b = { r: Math.floor(Math.random() * rows), c: Math.floor(Math.random() * cols) };
  } while (Math.abs(a.r - b.r) + Math.abs(a.c - b.c) < 20);

  const hue = Math.random() * 360;
  portals.push({
    a, b, hue,
    born: gen,
    lifespan: randRange(PORTAL_LIFESPAN[0], PORTAL_LIFESPAN[1]),
    spin: Math.random() * Math.PI * 2,
    pulsePhase: Math.random() * Math.PI * 2,
  });
  addShake(3);
  eventLog.textContent = "WORMHOLE OPENED";
  nextPortal = scheduleNext(PORTAL_INTERVAL);
}

function applyPortals() {
  for (const p of portals) {
    p.spin += 0.08;
    p.pulsePhase += 0.06;
    teleportZone(p.a, p.b, p);
    teleportZone(p.b, p.a, p);
  }

  portals = portals.filter(p => {
    if (gen - p.born >= p.lifespan) {
      addShockwave(p.a.r, p.a.c, 12, 20, p.hue);
      addShockwave(p.b.r, p.b.c, 12, 20, p.hue);
      addShake(4);
      eventLog.textContent = "WORMHOLE COLLAPSED";
      return false;
    }
    return true;
  });
}

function teleportZone(from, to, portal) {
  if (gen % 3 !== 0) return;
  const R = PORTAL_RADIUS;
  const candidates = [];
  for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) {
    if (dr * dr + dc * dc > R * R) continue;
    const r = (from.r + dr + rows) % rows, c = (from.c + dc + cols) % cols;
    if (age[r][c] > 0) candidates.push({ r, c });
  }
  if (candidates.length === 0) return;

  for (let i = 0; i < Math.min(2, candidates.length); i++) {
    const idx = Math.floor(Math.random() * candidates.length);
    const src = candidates.splice(idx, 1)[0];

    const destR = to.r + Math.round((Math.random() - 0.5) * R * 2);
    const destC = to.c + Math.round((Math.random() - 0.5) * R * 2);
    const dr = (destR + rows) % rows, dc = (destC + cols) % cols;
    if (age[dr][dc] === 0) {
      age[dr][dc] = age[src.r][src.c];
      faction[dr][dc] = faction[src.r][src.c];
      ghost[src.r][src.c] = GHOST_DECAY;
      ghostFaction[src.r][src.c] = faction[src.r][src.c];
      age[src.r][src.c] = 0;

      spawnParticle(src.c * CELL + CELL / 2, src.r * CELL + CELL / 2,
        portal.hue, 'spark', { life: 15, maxLife: 15, size: 2 });
      spawnParticle(dc * CELL + CELL / 2, dr * CELL + CELL / 2,
        portal.hue, 'spark', { life: 15, maxLife: 15, size: 2 });
    }
  }
}

function drawPortals() {
  for (const p of portals) {
    const life = 1 - (gen - p.born) / p.lifespan;
    const pulse = 0.6 + 0.4 * Math.sin(p.pulsePhase);

    const ax = p.a.c * CELL + CELL / 2, ay = p.a.r * CELL + CELL / 2;
    const bx = p.b.c * CELL + CELL / 2, by = p.b.r * CELL + CELL / 2;

    ctx.save();
    ctx.strokeStyle = `hsla(${p.hue}, 80%, 65%, ${0.06 * life * pulse})`;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 8]);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    for (const ep of [p.a, p.b]) {
      const x = ep.c * CELL + CELL / 2, y = ep.r * CELL + CELL / 2;
      const R = PORTAL_RADIUS * CELL;

      const grad = ctx.createRadialGradient(x, y, 0, x, y, R * 1.3);
      grad.addColorStop(0, `hsla(${p.hue}, 90%, 70%, ${0.15 * life * pulse})`);
      grad.addColorStop(0.5, `hsla(${p.hue}, 80%, 50%, ${0.06 * life})`);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x, y, R * 1.3, 0, Math.PI * 2); ctx.fill();

      ctx.save(); ctx.translate(x, y); ctx.rotate(p.spin);
      for (let i = 0; i < 3; i++) {
        const angle = (Math.PI * 2 / 3) * i;
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.7, angle, angle + 1.2);
        ctx.strokeStyle = `hsla(${(p.hue + i * 40) % 360}, 90%, 75%, ${0.35 * life * pulse})`;
        ctx.lineWidth = 1.5 + life;
        ctx.shadowColor = `hsla(${p.hue}, 100%, 65%, ${0.5 * life})`;
        ctx.shadowBlur = 8 * life;
        ctx.stroke();
      }
      ctx.restore();

      ctx.beginPath(); ctx.arc(x, y, CELL * 0.8, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${p.hue}, 70%, 85%, ${0.5 * pulse * life})`;
      ctx.shadowColor = `hsla(${p.hue}, 100%, 75%, ${0.6 * life})`;
      ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0;
    }
  }
}

// ============ COSMIC EVENTS ============

function meteorStrike() {
  const cr = Math.floor(Math.random() * rows), cc = Math.floor(Math.random() * cols);
  const R = randRange(METEOR_RADIUS[0], METEOR_RADIUS[1]);
  const mf = Math.random() < 0.5 ? 0 : 1;
  for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) {
    if (dr * dr + dc * dc > R * R) continue;
    const r = (cr + dr + rows) % rows, c = (cc + dc + cols) % cols;
    if (age[r][c] > 0) { ghost[r][c] = GHOST_DECAY; ghostFaction[r][c] = faction[r][c]; }
    age[r][c] = 0;
  }
  const ri = R + 1, ro = R + 3;
  for (let dr = -ro; dr <= ro; dr++) for (let dc = -ro; dc <= ro; dc++) {
    const d2 = dr * dr + dc * dc;
    if (d2 < ri * ri || d2 > ro * ro || Math.random() > 0.5) continue;
    const r = (cr + dr + rows) % rows, c = (cc + dc + cols) % cols;
    if (age[r][c] === 0) { age[r][c] = 1; faction[r][c] = mf; }
  }
  addShockwave(cr, cc, R + 20, 30, mf === 0 ? 220 : 10);
  addShake(R * 0.8);
  eventLog.textContent = `${mf === 0 ? "blue" : "red"} meteor! r=${R}`;
  nextMeteor = scheduleNext(METEOR_INTERVAL);
}

function cometPass() {
  const vert = Math.random() < 0.5;
  const sR = vert ? 0 : Math.floor(Math.random() * rows);
  const sC = vert ? Math.floor(Math.random() * cols) : 0;
  const drift = (Math.random() - 0.5) * 0.6, len = vert ? rows : cols;
  const cf = Math.random() < 0.5 ? 0 : 1;
  for (let i = 0; i < len; i++) {
    const r = vert ? i : Math.round(sR + drift * i), c = vert ? Math.round(sC + drift * i) : i;
    const wr = (r + rows) % rows, wc = (c + cols) % cols;
    for (let d = -1; d <= 1; d++) {
      const sr = vert ? wr : (wr + d + rows) % rows, sc = vert ? (wc + d + cols) % cols : wc;
      if (Math.random() < 0.45) { age[sr][sc] = 1; faction[sr][sc] = cf; ghost[sr][sc] = 0; }
    }
  }
  addShockwave(sR, sC, 8, 20, cf === 0 ? 210 : 0, { isComet: true, vertical: vert, drift });
  addShake(3);
  eventLog.textContent = `${cf === 0 ? "blue" : "red"} comet!`;
  nextComet = scheduleNext(COMET_INTERVAL);
}

function spawnBlackHole() {
  if (blackHoles.length >= BH_MAX) return;
  blackHoles.push({ r: Math.random() * rows, c: Math.random() * cols,
    dr: (Math.random() - 0.5) * 0.4, dc: (Math.random() - 0.5) * 0.4,
    lifespan: randRange(BH_LIFESPAN[0], BH_LIFESPAN[1]),
    born: gen, consumed: 0, spin: Math.random() * Math.PI * 2 });
  eventLog.textContent = `singularity detected`;
  nextBlackHole = scheduleNext(BH_INTERVAL);
}

function applyBlackHoles() {
  for (const bh of blackHoles) {
    bh.r = (bh.r + bh.dr + rows) % rows; bh.c = (bh.c + bh.dc + cols) % cols;
    bh.spin += 0.15;
    const br = Math.round(bh.r), bc = Math.round(bh.c);
    if (gen % 3 === 0) {
      for (let dist = BH_PULL_RADIUS; dist > BH_KILL_RADIUS; dist--)
        for (let dr = -dist; dr <= dist; dr++) for (let dc = -dist; dc <= dist; dc++) {
          const d2 = dr * dr + dc * dc;
          if (d2 > dist * dist || d2 <= (dist - 1) * (dist - 1)) continue;
          const sr = (br + dr + rows) % rows, sc = (bc + dc + cols) % cols;
          if (age[sr][sc] <= 0) continue;
          const mr = dr > 0 ? -1 : dr < 0 ? 1 : 0, mc = dc > 0 ? -1 : dc < 0 ? 1 : 0;
          const nr = (sr + mr + rows) % rows, nc = (sc + mc + cols) % cols;
          if (age[nr][nc] === 0) {
            age[nr][nc] = age[sr][sc]; faction[nr][nc] = faction[sr][sc];
            age[sr][sc] = 0; ghost[sr][sc] = Math.floor(GHOST_DECAY / 3);
            ghostFaction[sr][sc] = faction[nr][nc];
          }
        }
    }
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      if (dr * dr + dc * dc > BH_KILL_RADIUS * BH_KILL_RADIUS) continue;
      const kr = (br + dr + rows) % rows, kc = (bc + dc + cols) % cols;
      if (age[kr][kc] > 0) { bh.consumed++; ghost[kr][kc] = GHOST_DECAY; ghostFaction[kr][kc] = faction[kr][kc]; age[kr][kc] = 0; }
    }
  }
  blackHoles = blackHoles.filter(bh => {
    if (gen - bh.born >= bh.lifespan) {
      const br = Math.round(bh.r), bc = Math.round(bh.c), bf = Math.random() < 0.5 ? 0 : 1;
      for (let dr = -6; dr <= 6; dr++) for (let dc = -6; dc <= 6; dc++) {
        const d2 = dr * dr + dc * dc;
        if (d2 < 9 || d2 > 36 || Math.random() > 0.4) continue;
        const r = (br + dr + rows) % rows, c = (bc + dc + cols) % cols;
        if (age[r][c] === 0) { age[r][c] = 1; faction[r][c] = bf; }
      }
      addShockwave(br, bc, 15, 25, 280);
      addShake(6); eventLog.textContent = `singularity collapsed [${bh.consumed} devoured]`;
      return false;
    }
    return true;
  });
}

// ============ PRISMATIC BLOOM ============
// Color-theory entity: projects complementary/triadic/split-complementary harmonies
// that buff or debuff factions based on hue distance on the color wheel.

function hueDist(h1, h2) {
  const d = Math.abs(h1 - h2) % 360;
  return Math.min(d, 360 - d);
}

function prismActiveHues(hue, mode) {
  if (mode === 'complementary') return [hue, (hue + 180) % 360];
  if (mode === 'triadic') return [hue, (hue + 120) % 360, (hue + 240) % 360];
  // splitComplementary: primary + two hues ±30° from complement
  const comp = (hue + 180) % 360;
  return [hue, (comp + 30) % 360, (comp + 330) % 360];
}

function harmonyScore(factionHue, activeHues) {
  let minDist = 360;
  for (const ah of activeHues) {
    const d = hueDist(factionHue, ah);
    if (d < minDist) minDist = d;
  }
  if (minDist >= 90) return 0;
  return (1 + Math.cos(minDist * Math.PI / 90)) / 2;
}

function spawnPrism() {
  if (prisms.length >= PRISM_MAX) { nextPrism = scheduleNext(PRISM_INTERVAL); return; }

  // Weighted random mode selection
  const roll = Math.random();
  let modeIdx = 0, cumulative = 0;
  for (let i = 0; i < PRISM_MODE_WEIGHTS.length; i++) {
    cumulative += PRISM_MODE_WEIGHTS[i];
    if (roll < cumulative) { modeIdx = i; break; }
  }
  const mode = PRISM_MODES[modeIdx];

  // Spawn biased toward populated areas
  let bestR = Math.floor(Math.random() * rows), bestC = Math.floor(Math.random() * cols), bestPop = 0;
  for (let attempt = 0; attempt < 15; attempt++) {
    const tr = Math.floor(Math.random() * rows), tc = Math.floor(Math.random() * cols);
    let pop = 0;
    for (let dr = -6; dr <= 6; dr += 2) for (let dc = -6; dc <= 6; dc += 2) {
      const r = (tr + dr + rows) % rows, c = (tc + dc + cols) % cols;
      if (age[r][c] > 0) pop++;
    }
    if (pop > bestPop) { bestPop = pop; bestR = tr; bestC = tc; }
  }

  const baseHue = Math.random() * 360;
  const radius = randRange(PRISM_RADIUS[0], PRISM_RADIUS[1]);
  const hues = prismActiveHues(baseHue, mode);

  prisms.push({
    r: bestR, c: bestC,
    dr: (Math.random() - 0.5) * PRISM_DRIFT_SPEED * 2,
    dc: (Math.random() - 0.5) * PRISM_DRIFT_SPEED * 2,
    baseHue, hue: baseHue, radius,
    born: gen, lifespan: randRange(PRISM_LIFESPAN[0], PRISM_LIFESPAN[1]),
    mode, activeHues: hues,
    spin: Math.random() * Math.PI * 2, pulse: Math.random() * Math.PI * 2,
  });

  for (let i = 0; i < hues.length; i++) addShockwave(bestR, bestC, radius + 8 + i * 3, 30 + i * 5, hues[i]);
  addShake(4);

  const modeLabel = { complementary: 'COMPLEMENTARY', triadic: 'TRIADIC', splitComplementary: 'SPLIT-COMPLEMENTARY' };
  eventLog.textContent = `PRISMATIC BLOOM [${modeLabel[mode]}]`;
  nextPrism = scheduleNext(PRISM_INTERVAL);
}

function applyPrisms() {
  for (const pr of prisms) {
    pr.r = (pr.r + pr.dr + rows) % rows;
    pr.c = (pr.c + pr.dc + cols) % cols;
    pr.hue = (pr.hue + PRISM_HUE_DRIFT) % 360;
    pr.activeHues = prismActiveHues(pr.hue, pr.mode);
    pr.spin += 0.06;
    pr.pulse += 0.08;

    const br = Math.round(pr.r), bc = Math.round(pr.c);
    const R = pr.radius;

    for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) {
      const d2 = dr * dr + dc * dc;
      if (d2 > R * R) continue;
      const r = (br + dr + rows) % rows, c = (bc + dc + cols) % cols;
      if (age[r][c] <= 0) continue;

      const fac = faction[r][c];
      const score = harmonyScore(FACTION_HUES[fac], pr.activeHues);
      const proximity = 1 - Math.sqrt(d2) / R;

      if (score > 0.5) {
        // Harmonic: age boost, birth stimulus, particles
        if (gen % 3 === 0 && age[r][c] < 60) age[r][c] += 1;
        if (gen % 4 === 0 && Math.random() < 0.03 * proximity) {
          const bdr = Math.round((Math.random() - 0.5) * 3);
          const bdc = Math.round((Math.random() - 0.5) * 3);
          const nr = (r + bdr + rows) % rows, nc = (c + bdc + cols) % cols;
          if (age[nr][nc] === 0 && ghost[nr][nc] === 0) { age[nr][nc] = 1; faction[nr][nc] = fac; }
        }
        if (Math.random() < 0.004 * proximity) {
          const nearHue = pr.activeHues.reduce((best, ah) => hueDist(FACTION_HUES[fac], ah) < hueDist(FACTION_HUES[fac], best) ? ah : best, pr.activeHues[0]);
          spawnParticle(c * CELL + CELL / 2, r * CELL + CELL / 2, nearHue, 'bloom',
            { vx: (Math.random() - 0.5) * 0.5, vy: -(0.3 + Math.random() * 0.4), life: 20 + Math.random() * 15, maxLife: 35, size: 1.2 + Math.random() });
        }

        // Resonance: adjacent harmonic cells of a different faction
        if (pr.mode !== 'triadic') {
          for (let adr = -1; adr <= 1; adr++) for (let adc = -1; adc <= 1; adc++) {
            if (adr === 0 && adc === 0) continue;
            const ar = (r + adr + rows) % rows, ac = (c + adc + cols) % cols;
            if (age[ar][ac] <= 0 || faction[ar][ac] === fac) continue;
            if (harmonyScore(FACTION_HUES[faction[ar][ac]], pr.activeHues) > 0.5) {
              if (Math.random() < 0.01) {
                spawnParticle((c + ac) / 2 * CELL + CELL / 2, (r + ar) / 2 * CELL + CELL / 2,
                  (pr.hue + gen * 2) % 360, 'spark',
                  { vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, life: 15 + Math.random() * 15, maxLife: 30, size: 1.5 + Math.random() * 2 });
              }
              if (Math.random() < 0.008) {
                const edr = Math.round((Math.random() - 0.5) * 2), edc = Math.round((Math.random() - 0.5) * 2);
                const er = (r + edr + rows) % rows, ec = (c + edc + cols) % cols;
                if (age[er][ec] === 0 && ghost[er][ec] === 0) { age[er][ec] = 1; faction[er][ec] = Math.random() < 0.5 ? fac : faction[ar][ac]; }
              }
              break;
            }
          }
        }
      } else if (score < 0.3) {
        // Dissonant: extra death chance
        if (Math.random() < 0.015 * proximity) {
          ghost[r][c] = GHOST_DECAY; ghostFaction[r][c] = fac; age[r][c] = 0;
        }
      }
    }
  }

  // Remove expired prisms
  const modeLabel = { complementary: 'COMPLEMENTARY', triadic: 'TRIADIC', splitComplementary: 'SPLIT-COMPLEMENTARY' };
  prisms = prisms.filter(pr => {
    if (gen - pr.born >= pr.lifespan) {
      const br = Math.round(pr.r), bc = Math.round(pr.c);
      for (let i = 0; i < pr.activeHues.length; i++) addShockwave(br, bc, pr.radius + 5 + i * 4, 30 + i * 8, pr.activeHues[i]);
      addShake(5);
      for (let k = 0; k < 12; k++) {
        const angle = (Math.PI * 2 / 12) * k;
        spawnParticle(bc * CELL + CELL / 2, br * CELL + CELL / 2, (pr.hue + k * 30) % 360, 'spark',
          { vx: Math.cos(angle) * 3, vy: Math.sin(angle) * 3, life: 20 + Math.random() * 20, maxLife: 40, size: 2 + Math.random() * 2 });
      }
      eventLog.textContent = `${modeLabel[pr.mode]} BLOOM FADES`;
      return false;
    }
    return true;
  });
}

function drawPrisms() {
  for (const pr of prisms) {
    const x = pr.c * CELL + CELL / 2, y = pr.r * CELL + CELL / 2;
    const life = Math.min(1, Math.min((gen - pr.born) / 15, 1) * Math.min(1, (pr.lifespan - (gen - pr.born)) / 20));
    const pulse = 0.6 + 0.4 * Math.sin(pr.pulse);
    const R = pr.radius * CELL;

    // Aura gradient
    const ag = ctx.createRadialGradient(x, y, CELL * 2, x, y, R);
    ag.addColorStop(0, `hsla(${pr.activeHues[0]}, 70%, 60%, ${0.08 * life * pulse})`);
    ag.addColorStop(0.4, `hsla(${pr.activeHues[1 % pr.activeHues.length]}, 60%, 50%, ${0.04 * life})`);
    ag.addColorStop(0.8, `hsla(${pr.activeHues[pr.activeHues.length - 1]}, 50%, 40%, ${0.02 * life})`);
    ag.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = ag;
    ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();

    // Concentric color rings
    for (let i = 0; i < pr.activeHues.length; i++) {
      const ringR = R * (0.75 + i * 0.12);
      ctx.save(); ctx.translate(x, y);
      ctx.rotate(pr.spin * (i % 2 === 0 ? 0.03 : -0.03) * (i + 1));
      ctx.beginPath(); ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = `hsla(${pr.activeHues[i]}, 80%, 65%, ${0.12 * life * pulse})`;
      ctx.lineWidth = 1.5; ctx.setLineDash([4 + i * 2, 8 + i * 2]); ctx.stroke();
      ctx.setLineDash([]); ctx.restore();
    }

    // Central orb — rotating colored sectors
    ctx.save(); ctx.translate(x, y); ctx.rotate(pr.spin);
    const orbR = CELL * 2.5;
    for (let i = 0; i < pr.activeHues.length; i++) {
      const arcStart = (Math.PI * 2 / pr.activeHues.length) * i;
      const arcEnd = arcStart + (Math.PI * 2 / pr.activeHues.length);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, orbR, arcStart, arcEnd); ctx.closePath();
      ctx.fillStyle = `hsla(${pr.activeHues[i]}, 75%, 55%, ${0.35 * life})`;
      ctx.fill();
    }

    // White core glow
    ctx.beginPath(); ctx.arc(0, 0, CELL * 1.2, 0, Math.PI * 2);
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, CELL * 1.2);
    cg.addColorStop(0, `rgba(255, 255, 255, ${0.7 * life * pulse})`);
    cg.addColorStop(0.5, `hsla(${pr.hue}, 50%, 85%, ${0.4 * life})`);
    cg.addColorStop(1, `hsla(${pr.hue}, 60%, 60%, ${0.1 * life})`);
    ctx.fillStyle = cg;
    ctx.shadowColor = `hsla(${pr.hue}, 90%, 75%, ${0.5 * life})`;
    ctx.shadowBlur = 12 * life; ctx.fill(); ctx.shadowBlur = 0;
    ctx.restore();

    // Harmony glow overlay on cells
    if (life > 0.15) {
      const br = Math.round(pr.r), bc = Math.round(pr.c), iR = pr.radius;
      for (let dr = -iR; dr <= iR; dr++) for (let dc = -iR; dc <= iR; dc++) {
        const d2 = dr * dr + dc * dc;
        if (d2 > iR * iR) continue;
        const cr = (br + dr + rows) % rows, cc = (bc + dc + cols) % cols;
        if (age[cr][cc] <= 0) continue;
        const score = harmonyScore(FACTION_HUES[faction[cr][cc]], pr.activeHues);
        if (score > 0.5) {
          let nearHue = pr.activeHues[0], nearDist = hueDist(FACTION_HUES[faction[cr][cc]], nearHue);
          for (let i = 1; i < pr.activeHues.length; i++) {
            const d = hueDist(FACTION_HUES[faction[cr][cc]], pr.activeHues[i]);
            if (d < nearDist) { nearDist = d; nearHue = pr.activeHues[i]; }
          }
          const prox = 1 - Math.sqrt(d2) / iR;
          ctx.fillStyle = `hsla(${nearHue}, 70%, 75%, ${0.08 * life * pulse * prox * score})`;
          ctx.fillRect(cc * CELL, cr * CELL, CELL - GAP, CELL - GAP);
        }
      }
    }

    // Mode symbol under orb
    const modeChar = { complementary: '\u2194', triadic: '\u25B3', splitComplementary: '\u2726' };
    ctx.font = `${CELL * 1.2}px monospace`; ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(255, 255, 255, ${0.4 * life * pulse})`;
    ctx.fillText(modeChar[pr.mode], x, y + CELL * 2.5 + CELL * 2);
  }
}
