/* 10 Real-Time Procedural Pure-ASCII Visual Presets */

window.ASCII_PRESETS = [
  { id: "sea", label: "01 Sea & Beach" },
  { id: "fireworks", label: "02 Japan Fireworks" },
  { id: "fire", label: "03 Campfire" },
  { id: "matrix", label: "04 Matrix Rain" },
  { id: "sakura", label: "05 Sakura Breeze" },
  { id: "stars", label: "06 Starfield Warp" },
  { id: "aurora", label: "07 Aurora Sky" },
  { id: "cityrain", label: "08 Neon City Rain" },
  { id: "plasma", label: "09 Plasma Wave" },
  { id: "blackhole", label: "10 Black Hole" },
];

window.createPresetEngine = function createPresetEngine() {
  let fireBuf = null;
  let fireW = 0;
  let fireH = 0;

  let matrixCols = [];
  let matrixW = 0;

  let stars = [];
  let petals = [];
  let rainDrops = [];
  let fireworks = [];
  let sparks = [];
  let lastFwSpawn = 0;

  const ASCII_CHARS = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";

  function ensureStars(count) {
    if (stars.length === count) return;
    stars = Array.from({ length: count }, () => ({
      x: (Math.random() - 0.5) * 2,
      y: (Math.random() - 0.5) * 2,
      z: Math.random(),
      hue: Math.random() > 0.7 ? 195 : Math.random() > 0.5 ? 270 : 0,
    }));
  }

  function ensurePetals(cols, rows) {
    const target = Math.max(45, Math.floor(cols * 0.45));
    if (petals.length === target) return;
    petals = Array.from({ length: target }, () => ({
      x: Math.random() * cols,
      y: Math.random() * rows,
      vx: 0.18 + Math.random() * 0.25,
      vy: 0.12 + Math.random() * 0.18,
      phase: Math.random() * Math.PI * 2,
      ch: ["*", ".", "'", ",", "~"][Math.floor(Math.random() * 5)],
    }));
  }

  function ensureRain(cols, rows) {
    const target = Math.max(50, Math.floor(cols * 0.55));
    if (rainDrops.length === target) return;
    rainDrops = Array.from({ length: target }, () => ({
      x: Math.random() * cols,
      y: Math.random() * rows,
      speed: 0.55 + Math.random() * 0.75,
      color: Math.random() > 0.5 ? [56, 189, 248] : [236, 72, 153],
    }));
  }

  function spawnFirework(cols, rows) {
    const palettes = [
      [[255, 215, 90], [255, 140, 40], [255, 250, 210]],     // Gold Chrysanthemum
      [[255, 130, 190], [255, 195, 225], [244, 63, 94]],     // Sakura Pink
      [[56, 189, 248], [167, 139, 250], [224, 242, 254]],    // Cyan-Violet
      [[74, 222, 128], [250, 204, 21], [255, 255, 255]],     // Emerald-Gold
    ];
    const pal = palettes[Math.floor(Math.random() * palettes.length)];
    fireworks.push({
      x: cols * (0.18 + Math.random() * 0.64),
      y: rows * 0.96,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -(0.75 + Math.random() * 0.45),
      targetY: rows * (0.18 + Math.random() * 0.32),
      pal,
    });
  }

  function explodeFirework(fw) {
    const count = 48 + Math.floor(Math.random() * 32);
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.15;
      const spd = 0.25 + Math.random() * 0.95;
      const col = fw.pal[Math.floor(Math.random() * fw.pal.length)];
      sparks.push({
        x: fw.x,
        y: fw.y,
        vx: Math.cos(ang) * spd * 1.45,
        vy: Math.sin(ang) * spd * 0.85,
        life: 1.0,
        decay: 0.018 + Math.random() * 0.018,
        rgb: col,
      });
    }
  }

  function render(presetId, ctx, cols, rows, cellW, cellH, tSec, isLight) {
    const outW = cols * cellW;
    const outH = rows * cellH;
    ctx.fillStyle = isLight ? "#ffffff" : "#06070a";
    ctx.fillRect(0, 0, outW, outH);
    ctx.font = `${cellH - 1}px "Cascadia Mono", "Consolas", monospace`;
    ctx.textBaseline = "top";

    const lines = [];
    const drawChar = (x, y, ch, r, g, b) => {
      if (isLight) {
        ctx.fillStyle = `rgb(${Math.max(0, r - 60)},${Math.max(0, g - 60)},${Math.max(0, b - 60)})`;
      } else {
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      }
      ctx.fillText(ch, x * cellW, y * cellH);
    };

    if (presetId === "sea") {
      for (let y = 0; y < rows; y++) {
        let rowStr = "";
        const ny = y / rows;
        for (let x = 0; x < cols; x++) {
          const nx = x / cols;
          const shoreY = 0.72 + 0.045 * Math.sin(nx * 7 + tSec * 1.6) + 0.025 * Math.cos(nx * 13 - tSec * 1.1);
          const wave1 = 0.04 * Math.sin(nx * 10 + tSec * 2.4) + 0.02 * Math.cos(nx * 18 - tSec * 1.7);
          const horizon = 0.24;

          let ch = " ";
          let r = 20, g = 30, b = 60;

          if (ny < horizon) {
            // Sunset / Coastal Sky
            const skyT = ny / horizon;
            r = Math.round(25 + skyT * 190);
            g = Math.round(35 + skyT * 110);
            b = Math.round(95 + (1 - skyT) * 90);
            const sunDist = Math.hypot((nx - 0.75) * 1.8, (ny - 0.11) * 3.2);
            if (sunDist < 0.16) {
              ch = sunDist < 0.09 ? "@" : "*";
              r = 255; g = 225; b = 130;
            } else if (Math.sin(nx * 25 + ny * 10 + tSec * 0.3) > 0.86) {
              ch = ".";
            }
          } else if (ny < shoreY) {
            const seaDepth = (ny - horizon) / (shoreY - horizon);
            const ripple = Math.sin(nx * 24 + ny * 34 - tSec * 3.2 + wave1 * 20);
            const foamEdge = shoreY - ny;

            if (foamEdge < 0.045 + 0.015 * Math.sin(nx * 20 + tSec * 3)) {
              ch = ripple > 0.2 ? "#" : "~";
              r = 225; g = 248; b = 255;
            } else if (ripple > 0.68) {
              ch = "~";
              r = 140; g = 225; b = 250;
            } else if (ripple > 0.1) {
              ch = "=";
              r = Math.round(15 + seaDepth * 40);
              g = Math.round(95 + seaDepth * 105);
              b = Math.round(170 + seaDepth * 65);
            } else {
              ch = "-";
              r = Math.round(10 + seaDepth * 25);
              g = Math.round(65 + seaDepth * 80);
              b = Math.round(145 + seaDepth * 55);
            }
          } else {
            // Golden Sand Beach
            const sandT = (ny - shoreY) / (1 - shoreY);
            const grain = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
            const frac = grain - Math.floor(grain);
            const wet = sandT < 0.18;
            ch = wet ? ":" : frac > 0.65 ? "." : frac > 0.3 ? "," : "'";
            r = wet ? 175 : Math.round(215 + frac * 30);
            g = wet ? 140 : Math.round(178 + frac * 25);
            b = wet ? 95 : Math.round(115 + frac * 20);
          }
          rowStr += ch;
          if (ch !== " ") drawChar(x, y, ch, r, g, b);
        }
        lines.push(rowStr);
      }
      return lines.join("\n");
    }

    if (presetId === "fireworks") {
      if (tSec - lastFwSpawn > 0.45 && fireworks.length < 4) {
        spawnFirework(cols, rows);
        lastFwSpawn = tSec;
      }

      const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
      // Subtle twinkling stars
      for (let i = 0; i < Math.floor(cols * 0.4); i++) {
        const sx = (i * 73 + 17) % cols;
        const sy = (i * 37 + 11) % Math.max(4, Math.floor(rows * 0.7));
        if (Math.sin(tSec * 2 + i) > 0.3) {
          grid[sy][sx] = { ch: ".", r: 90, g: 105, b: 140 };
        }
      }

      for (let i = fireworks.length - 1; i >= 0; i--) {
        const fw = fireworks[i];
        fw.x += fw.vx;
        fw.y += fw.vy;
        const gx = Math.round(fw.x);
        const gy = Math.round(fw.y);
        if (gy >= 0 && gy < rows && gx >= 0 && gx < cols) {
          grid[gy][gx] = { ch: "|", r: 255, g: 230, b: 160 };
        }
        if (fw.y <= fw.targetY) {
          explodeFirework(fw);
          fireworks.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.016; // Gravity
        sp.vx *= 0.985;
        sp.life -= sp.decay;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        const gx = Math.round(sp.x);
        const gy = Math.round(sp.y);
        if (gy >= 0 && gy < rows && gx >= 0 && gx < cols) {
          const ch = sp.life > 0.75 ? "*" : sp.life > 0.45 ? "+" : sp.life > 0.2 ? ":" : ".";
          grid[gy][gx] = {
            ch,
            r: Math.round(sp.rgb[0] * sp.life),
            g: Math.round(sp.rgb[1] * sp.life),
            b: Math.round(sp.rgb[2] * sp.life),
          };
        }
      }

      for (let y = 0; y < rows; y++) {
        let s = "";
        for (let x = 0; x < cols; x++) {
          const cell = grid[y][x];
          if (cell) {
            s += cell.ch;
            drawChar(x, y, cell.ch, cell.r, cell.g, cell.b);
          } else {
            s += " ";
          }
        }
        lines.push(s);
      }
      return lines.join("\n");
    }

    if (presetId === "fire") {
      if (fireW !== cols || fireH !== rows || !fireBuf) {
        fireW = cols;
        fireH = rows;
        fireBuf = new Float32Array(cols * rows);
      }
      // Seed embers at bottom row
      for (let x = 0; x < cols; x++) {
        const edge = Math.sin((x / cols) * Math.PI);
        fireBuf[(rows - 1) * cols + x] = edge * (0.65 + Math.random() * 0.45);
      }
      // Propagate heat upward with turbulence
      for (let y = 0; y < rows - 1; y++) {
        for (let x = 0; x < cols; x++) {
          const below = fireBuf[(y + 1) * cols + x];
          const bl = fireBuf[(y + 1) * cols + Math.max(0, x - 1)];
          const br = fireBuf[(y + 1) * cols + Math.min(cols - 1, x + 1)];
          const b2 = y + 2 < rows ? fireBuf[(y + 2) * cols + x] : below;
          const cool = 0.015 + Math.random() * 0.032;
          fireBuf[y * cols + x] = Math.max(0, (below + bl + br + b2) * 0.25 - cool);
        }
      }
      const fireRamp = " .,:;+*oO#@";
      for (let y = 0; y < rows; y++) {
        let s = "";
        for (let x = 0; x < cols; x++) {
          const v = Math.min(1, fireBuf[y * cols + x]);
          const ch = fireRamp[Math.floor(v * (fireRamp.length - 1))];
          s += ch;
          if (ch !== " ") {
            const r = Math.min(255, Math.round(v * 380));
            const g = Math.min(255, Math.round(Math.max(0, v - 0.25) * 320));
            const b = Math.min(255, Math.round(Math.max(0, v - 0.68) * 500));
            drawChar(x, y, ch, r, g, b);
          }
        }
        lines.push(s);
      }
      return lines.join("\n");
    }

    if (presetId === "matrix") {
      if (matrixW !== cols) {
        matrixW = cols;
        matrixCols = Array.from({ length: cols }, () => ({
          y: Math.random() * rows,
          speed: 0.35 + Math.random() * 0.65,
          len: 8 + Math.floor(Math.random() * 18),
        }));
      }
      const glyphs = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ@#$%&*";
      const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
      for (let x = 0; x < cols; x++) {
        const col = matrixCols[x];
        col.y += col.speed;
        if (col.y - col.len > rows) {
          col.y = -Math.random() * 8;
          col.speed = 0.35 + Math.random() * 0.65;
        }
        const head = Math.floor(col.y);
        for (let k = 0; k < col.len; k++) {
          const gy = head - k;
          if (gy >= 0 && gy < rows) {
            const fade = 1 - k / col.len;
            const ch = glyphs[(x * 13 + gy * 7 + Math.floor(tSec * 8)) % glyphs.length];
            if (k === 0) grid[gy][x] = { ch, r: 220, g: 255, b: 230 };
            else grid[gy][x] = { ch, r: 20, g: Math.round(60 + fade * 195), b: 40 };
          }
        }
      }
      for (let y = 0; y < rows; y++) {
        let s = "";
        for (let x = 0; x < cols; x++) {
          const c = grid[y][x];
          if (c) {
            s += c.ch;
            drawChar(x, y, c.ch, c.r, c.g, c.b);
          } else s += " ";
        }
        lines.push(s);
      }
      return lines.join("\n");
    }

    if (presetId === "sakura") {
      ensurePetals(cols, rows);
      const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (y > rows * 0.85) {
            grid[y][x] = { ch: "~", r: 90, g: 55, b: 85 };
          }
        }
      }
      for (const p of petals) {
        p.x = (p.x + p.vx + Math.sin(tSec * 2 + p.phase) * 0.12) % cols;
        p.y = (p.y + p.vy) % rows;
        const gx = Math.floor(p.x);
        const gy = Math.floor(p.y);
        if (gy >= 0 && gy < rows && gx >= 0 && gx < cols) {
          grid[gy][gx] = { ch: p.ch, r: 255, g: 165, b: 205 };
        }
      }
      for (let y = 0; y < rows; y++) {
        let s = "";
        for (let x = 0; x < cols; x++) {
          const c = grid[y][x];
          if (c) {
            s += c.ch;
            drawChar(x, y, c.ch, c.r, c.g, c.b);
          } else s += " ";
        }
        lines.push(s);
      }
      return lines.join("\n");
    }

    if (presetId === "stars") {
      ensureStars(Math.max(120, Math.floor(cols * 1.4)));
      const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
      for (const st of stars) {
        st.z -= 0.018;
        if (st.z <= 0.03) {
          st.x = (Math.random() - 0.5) * 2;
          st.y = (Math.random() - 0.5) * 2;
          st.z = 1.0;
        }
        const sx = Math.floor((st.x / st.z) * (cols * 0.45) + cols * 0.5);
        const sy = Math.floor((st.y / st.z) * (rows * 0.45) + rows * 0.5);
        if (sx >= 0 && sx < cols && sy >= 0 && sy < rows) {
          const bright = 1 - st.z;
          const ch = bright > 0.75 ? "@" : bright > 0.5 ? "*" : bright > 0.25 ? "+" : ".";
          const bVal = Math.round(90 + bright * 165);
          const r = st.hue === 195 ? Math.round(bVal * 0.5) : bVal;
          const g = st.hue === 270 ? Math.round(bVal * 0.55) : bVal;
          grid[sy][sx] = { ch, r, g, b: bVal };
        }
      }
      for (let y = 0; y < rows; y++) {
        let s = "";
        for (let x = 0; x < cols; x++) {
          const c = grid[y][x];
          if (c) {
            s += c.ch;
            drawChar(x, y, c.ch, c.r, c.g, c.b);
          } else s += " ";
        }
        lines.push(s);
      }
      return lines.join("\n");
    }

    if (presetId === "aurora") {
      const ramp = " .,:;~=+*#%@";
      for (let y = 0; y < rows; y++) {
        let s = "";
        const ny = y / rows;
        for (let x = 0; x < cols; x++) {
          const nx = x / cols;
          const wave =
            Math.sin(nx * 6 + tSec * 0.9) * 0.14 +
            Math.cos(nx * 11 - tSec * 0.6) * 0.08;
          const band = Math.exp(-Math.pow((ny - (0.38 + wave)) * 5.2, 2));
          const shimmer = 0.5 + 0.5 * Math.sin(nx * 20 - tSec * 2.2 + ny * 8);
          const lum = Math.min(1, band * (0.45 + 0.55 * shimmer));
          if (ny > 0.86) {
            const mt = Math.sin(nx * 16) * 0.04 + Math.cos(nx * 7) * 0.05;
            const ch = ny > 0.90 + mt ? "#" : " ";
            s += ch;
            if (ch !== " ") drawChar(x, y, ch, 22, 28, 42);
          } else if (lum > 0.08) {
            const ch = ramp[Math.floor(lum * (ramp.length - 1))];
            s += ch;
            const r = Math.round(lum * 130 * (1 - shimmer * 0.4));
            const g = Math.round(90 + lum * 165);
            const b = Math.round(140 + lum * 115);
            drawChar(x, y, ch, r, g, b);
          } else {
            s += " ";
          }
        }
        lines.push(s);
      }
      return lines.join("\n");
    }

    if (presetId === "cityrain") {
      ensureRain(cols, rows);
      const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
      for (let x = 0; x < cols; x++) {
        const bHeight = Math.floor(rows * (0.28 + 0.25 * Math.abs(Math.sin(Math.floor(x / 6) * 2.7))));
        for (let y = rows - bHeight; y < rows; y++) {
          const isWin = x % 3 === 1 && y % 2 === 1 && ((x * 7 + y * 13) % 5 === 0);
          grid[y][x] = isWin
            ? { ch: "#", r: 250, g: 204, b: 21 }
            : { ch: "|", r: 35, g: 45, b: 68 };
        }
      }
      for (const d of rainDrops) {
        d.y = (d.y + d.speed) % rows;
        const gx = Math.floor(d.x);
        const gy = Math.floor(d.y);
        if (gy >= 0 && gy < rows && gx >= 0 && gx < cols) {
          grid[gy][gx] = { ch: "/", r: d.color[0], g: d.color[1], b: d.color[2] };
        }
      }
      for (let y = 0; y < rows; y++) {
        let s = "";
        for (let x = 0; x < cols; x++) {
          const c = grid[y][x];
          if (c) {
            s += c.ch;
            drawChar(x, y, c.ch, c.r, c.g, c.b);
          } else s += " ";
        }
        lines.push(s);
      }
      return lines.join("\n");
    }

    if (presetId === "plasma") {
      for (let y = 0; y < rows; y++) {
        let s = "";
        const ny = y / rows;
        for (let x = 0; x < cols; x++) {
          const nx = x / cols;
          const v =
            Math.sin(nx * 8 + tSec * 1.6) +
            Math.sin(ny * 10 - tSec * 1.3) +
            Math.sin((nx + ny) * 7 + tSec) +
            Math.sin(Math.hypot(nx - 0.5, ny - 0.5) * 14 - tSec * 2);
          const norm = (v + 4) / 8;
          const ch = ASCII_CHARS[Math.floor(norm * (ASCII_CHARS.length - 1))];
          s += ch;
          const r = Math.round(128 + 127 * Math.sin(norm * Math.PI * 2));
          const g = Math.round(128 + 127 * Math.sin(norm * Math.PI * 2 + 2.1));
          const b = Math.round(128 + 127 * Math.sin(norm * Math.PI * 2 + 4.2));
          if (ch !== " ") drawChar(x, y, ch, r, g, b);
        }
        lines.push(s);
      }
      return lines.join("\n");
    }

    // 10. Black Hole Accretion Disk
    const ramp = " .'`^,:;~=+*#%@";
    for (let y = 0; y < rows; y++) {
      let s = "";
      const dy = (y / rows - 0.5) * 2.1;
      for (let x = 0; x < cols; x++) {
        const dx = (x / cols - 0.5) * 2.1;
        const dist = Math.hypot(dx, dy * 1.25);
        if (dist < 0.23) {
          s += " ";
          continue;
        }
        const ang = Math.atan2(dy * 1.25, dx);
        const swirl = 0.5 + 0.5 * Math.sin(ang * 4 - dist * 16 + tSec * 3.8);
        const ring = Math.exp(-Math.pow((dist - 0.34) * 5.5, 2));
        const disk = Math.exp(-Math.pow(dy * 3.5, 2)) * Math.max(0, 1 - dist * 0.8);
        const lum = Math.min(1, ring * 0.95 + disk * (0.4 + 0.6 * swirl));
        if (lum > 0.08) {
          const ch = ramp[Math.floor(lum * (ramp.length - 1))];
          s += ch;
          const r = Math.min(255, Math.round(140 + lum * 115));
          const g = Math.min(255, Math.round(50 + lum * 150));
          const b = Math.min(255, Math.round(180 * (1 - lum * 0.5) + lum * 90));
          drawChar(x, y, ch, r, g, b);
        } else {
          s += " ";
        }
      }
      lines.push(s);
    }
    return lines.join("\n");
  }

  return { render };
};
