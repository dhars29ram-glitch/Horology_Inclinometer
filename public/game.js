(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const $ = id => document.getElementById(id);

  const W = 800, H = 500, COLS = 10, ROWS = 7, CELL = 64;
  const LEVEL_NAMES = [
    "The First Tick", "Pendulum Hall", "Brass Switchback", "The Quiet Gear",
    "Five-Fold Gravity", "Coil Chamber", "The Crooked Dial", "Clockmaker's Stair",
    "The Lost Escapement", "The Turning Vault", "Broken Balance", "The Long Descent",
    "Mainspring Maze", "The Hollow Minute", "Pallet Cathedral", "The Last Winding",
    "The Unsteady Hour", "A Clock Without Hands", "The Final Incline", "Beyond the Dial"
  ];

  const playerId = (() => {
    let id = localStorage.getItem("horologyPlayerId");
    if (!id) {
      id = "watch_" + Math.random().toString(36).slice(2, 11);
      localStorage.setItem("horologyPlayerId", id);
    }
    return id;
  })();

  const levelData = Array.from({ length: 20 }, (_, i) => ({
    id: i + 1,
    name: LEVEL_NAMES[i],
    walls: 4 + Math.min(10, Math.floor(i * 0.65)),
    coils: i < 1 ? 0 : Math.min(5, Math.floor((i + 1) / 4)),
    targetMoves: Math.max(13, 27 - i),
    tiltLimit: 2 + Math.floor(i / 5)
  }));

  let level = 1;
  let state = "menu";
  let actions = 0;
  let gravity = 0;
  let moves = 0;
  let score = 0;
  let bestScore = Number(localStorage.getItem("horologyBestScore") || 0);
  let unlocked = Math.max(1, Math.min(20, Number(localStorage.getItem("horologyUnlocked") || 1)));
  let completedLevels = new Set(JSON.parse(localStorage.getItem("horologyCompleted") || "[]"));

  let player = { x: 1, y: 5 };
  let exit = { x: 8, y: 1 };
  let bobA = { x: 1, y: 5.45 };
  let bobB = { x: 1, y: 5.85 };
  let walls = [];
  let coils = [];
  let path = [];
  let lastMessage = "";

  const dirs = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
  const gravityNames = ["DOWN ↓", "LEFT ←", "UP ↑", "RIGHT →"];
  const gravityVectors = [[0, 1], [-1, 0], [0, -1], [1, 0]];

  function syncBobs() {
    const [gx, gy] = gravityVectors[gravity];
    bobA = { x: player.x + gx * 0.45, y: player.y + gy * 0.45 };
    bobB = { x: player.x + gx * 0.85, y: player.y + gy * 0.85 };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  window.addEventListener("resize", resize);

  function seeded(n, lvl) {
    const x = Math.sin(n * 127.1 + lvl * 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function shortestPathLength(start, goal, wallList, coilList) {
    const blocked = new Set();
    wallList.forEach(w => blocked.add(`${w.x},${w.y}`));
    coilList.forEach(c => { if (c.active) blocked.add(`${c.x},${c.y}`); });

    const key = (x, y) => `${x},${y}`;
    const queue = [{ x: start.x, y: start.y, dist: 0 }];
    const visited = new Set([key(start.x, start.y)]);

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.x === goal.x && cur.y === goal.y) return cur.dist;
      for (const [dx, dy] of Object.values(dirs)) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const k = key(nx, ny);
        if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
        if (blocked.has(k) || visited.has(k)) continue;
        visited.add(k);
        queue.push({ x: nx, y: ny, dist: cur.dist + 1 });
      }
    }
    return Infinity;
  }

  function newLevel(n) {
    level = Math.max(1, Math.min(20, n));
    actions = 0;
    gravity = 0;
    moves = 0;
    score = 0;
    lastMessage = "";
    state = "playing";
    player = { x: 1, y: 5 };
    exit = { x: 8, y: 1 };
    walls = [];
    coils = [];
    syncBobs();

    const cfg = levelData[level - 1];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) {
          walls.push({ x, y });
        }
      }
    }

    const route = [
      { x: 1, y: 5 }, { x: 2, y: 5 }, { x: 3, y: 5 }, { x: 4, y: 5 },
      { x: 4, y: 4 }, { x: 4, y: 3 }, { x: 5, y: 3 }, { x: 6, y: 3 },
      { x: 6, y: 2 }, { x: 7, y: 2 }, { x: 8, y: 2 }, { x: 8, y: 1 }
    ];
    path = route;
    const safe = new Set(route.map(p => `${p.x},${p.y}`));

    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLS - 1; x++) {
        if (safe.has(`${x},${y}`)) continue;
        if (seeded(x * 13 + y * 7 + level, level) < cfg.walls / 55) {
          walls.push({ x, y });
        }
      }
    }

    // Place mechanical coils without ever creating an unsolvable chamber.
    const usedCoils = new Set([`${player.x},${player.y}`, `${exit.x},${exit.y}`]);
    for (let i = 0; i < cfg.coils; i++) {
      const candidate = route[4 + ((i * 2 + level) % 6)];
      const k = `${candidate.x},${candidate.y}`;
      if (usedCoils.has(k)) continue;
      const trial = { x: candidate.x, y: candidate.y, phase: i * 1.7, active: true };
      coils.push(trial);
      const dist = shortestPathLength(player, exit, walls, coils);
      if (dist <= cfg.targetMoves + 6) {
        usedCoils.add(k);
      } else {
        coils.pop();
        // Try placing on an adjacent open non-wall cell so hazards still scale.
        for (let y = 1; y < ROWS - 1; y++) {
          for (let x = 1; x < COLS - 1; x++) {
            const altKey = `${x},${y}`;
            if (usedCoils.has(altKey) || cellBlocked(x, y)) continue;
            const alt = { x, y, phase: i * 1.7, active: true };
            coils.push(alt);
            if (shortestPathLength(player, exit, walls, coils) <= cfg.targetMoves + 6) {
              usedCoils.add(altKey);
              y = ROWS;
              break;
            }
            coils.pop();
          }
        }
      }
    }

    $("levelNumber").textContent = String(level).padStart(2, "0");
    $("levelGrid").classList.add("hidden");
    $("overlay").classList.add("hidden");
    updateHud();
    draw();
  }

  function cellBlocked(x, y) {
    return walls.some(w => w.x === x && w.y === y);
  }

  function coilAt(x, y) {
    return coils.some(c => c.active && c.x === x && c.y === y);
  }

  function doAction() {
    actions++;
    if (actions % 5 === 0) {
      gravity = (gravity + 1) % 4;
      lastMessage = "GRAVITY SHIFTED";
    }
    syncBobs();
    updateHud();
  }

  function move(dir) {
    if (state !== "playing" || !dirs[dir]) return;
    const [dx, dy] = dirs[dir];
    const nx = player.x + dx;
    const ny = player.y + dy;
    if (cellBlocked(nx, ny)) return;
    if (coilAt(nx, ny)) {
      lose("The slipping mainspring caught the load.");
      return;
    }

    player.x = nx;
    player.y = ny;
    moves++;
    doAction();

    if (player.x === exit.x && player.y === exit.y) {
      win();
      return;
    }
    if (moves > levelData[level - 1].targetMoves + 12) {
      lose("The load became unstable. The mechanism resets.");
      return;
    }
    updateHud();
    draw();
  }

  function tilt(amount) {
    if (state !== "playing") return;
    gravity = (gravity + amount + 4) % 4;
    actions++;
    moves++;
    lastMessage = "INCLINOMETER TILTED";
    syncBobs();
    if (moves > levelData[level - 1].targetMoves + 12) {
      lose("The balance slipped beyond its safe range.");
      return;
    }
    updateHud();
    draw();
  }

  function saveLocalProgress() {
    localStorage.setItem("horologyBestScore", String(bestScore));
    localStorage.setItem("horologyUnlocked", String(unlocked));
    localStorage.setItem("horologyCompleted", JSON.stringify([...completedLevels].sort((a, b) => a - b)));
  }

  function win() {
    state = "won";
    score = Math.max(100, 1000 - moves * 25 - level * 8);
    bestScore = Math.max(bestScore, score);
    completedLevels.add(level);
    unlocked = Math.min(20, Math.max(unlocked, level + 1));
    saveLocalProgress();
    saveProgress(true);
    showOverlay(
      "CHAMBER STABILIZED",
      `Level ${level} complete. Score: ${score}. The next mechanism is waiting.`,
      level === 20 ? "COMPLETE THE ODYSSEY" : "NEXT LEVEL",
      () => (level === 20 ? showEnding() : newLevel(level + 1))
    );
    draw();
  }

  function lose(message) {
    state = "lost";
    showOverlay("THE WATCH HAS STOPPED", message, "RETRY LEVEL", () => newLevel(level));
    draw();
  }

  function showEnding() {
    state = "complete";
    showOverlay(
      "THE ODYSSEY IS COMPLETE",
      "All 20 chambers have been stabilized. The pocket watch falls silent… for now.",
      "PLAY AGAIN",
      () => newLevel(1)
    );
  }

  function showOverlay(title, text, button, fn, showLevels = false) {
    $("overlayTitle").textContent = title;
    $("overlayText").textContent = text;
    $("overlayButton").textContent = button;
    $("overlayEyebrow").textContent = state === "lost" ? "MECHANISM FAILURE" : "HOROLOGY INCLINOMETER";
    $("overlayButton").onclick = fn;
    $("levelGrid").classList.toggle("hidden", !showLevels);
    $("overlay").classList.remove("hidden");
  }

  async function saveProgress(completed) {
    try {
      const r = await fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId, level, score, completed })
      });
      if (r.ok) {
        const p = await r.json();
        unlocked = Math.max(unlocked, p.unlockedLevel || 1);
        bestScore = Math.max(bestScore, p.bestScore || 0);
        if (Array.isArray(p.completedLevels)) {
          p.completedLevels.forEach(lvl => completedLevels.add(lvl));
        }
        saveLocalProgress();
        $("scoreLabel").textContent = bestScore;
      }
    } catch (_e) {
      /* Game remains playable offline; local progress is still stored. */
    }
  }

  async function loadProgress() {
    try {
      const r = await fetch("/api/progress");
      if (!r.ok) return;
      const p = await r.json();
      const mine = p[playerId];
      if (mine) {
        unlocked = Math.max(unlocked, mine.unlockedLevel || 1);
        bestScore = Math.max(bestScore, mine.bestScore || 0);
        if (Array.isArray(mine.completedLevels)) {
          mine.completedLevels.forEach(lvl => completedLevels.add(lvl));
        }
        saveLocalProgress();
        $("scoreLabel").textContent = bestScore;
      }
    } catch (_e) {
      /* Backend is optional for local-only play. */
    }
  }

  function updateHud() {
    $("gravityLabel").textContent = gravityNames[gravity];
    $("shiftCount").textContent = String(5 - (actions % 5));
    $("balanceLabel").textContent = gravity % 2 === 0 ? "STABLE" : "CHECK";
    $("scoreLabel").textContent = bestScore;
  }

  function drawGear(cx, cy, r, teeth, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < teeth * 4; i++) {
      const a = (i * Math.PI * 2) / (teeth * 4);
      const rr = i % 4 < 2 ? r : r - 8;
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#261b12");
    bg.addColorStop(1, "#0c0a09");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    drawGear(105, 95, 70, 12, "#50391f");
    drawGear(700, 390, 100, 16, "#39291a");
    drawGear(670, 80, 42, 10, "#634622");

    const ox = 80, oy = 26;

    path.forEach((p, i) => {
      ctx.fillStyle = i === path.length - 1 ? "#8a622d" : "#49321d";
      ctx.fillRect(ox + p.x * CELL + 4, oy + p.y * CELL + 4, CELL - 8, CELL - 8);
    });

    walls.forEach(w => {
      ctx.fillStyle = "#171310";
      ctx.fillRect(ox + w.x * CELL + 2, oy + w.y * CELL + 2, CELL - 4, CELL - 4);
      ctx.strokeStyle = "#594126";
      ctx.strokeRect(ox + w.x * CELL + 3, oy + w.y * CELL + 3, CELL - 6, CELL - 6);
    });

    ctx.strokeStyle = "#795a32";
    ctx.globalAlpha = 0.22;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(ox + x * CELL, oy);
      ctx.lineTo(ox + x * CELL, oy + ROWS * CELL);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(ox, oy + y * CELL);
      ctx.lineTo(ox + COLS * CELL, oy + y * CELL);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    coils.forEach(c => {
      if (!c.active) return;
      const x = ox + c.x * CELL + CELL / 2;
      const y = oy + c.y * CELL + CELL / 2;
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = "#d35b38";
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let t = 0; t < Math.PI * 5; t += 0.1) {
        const r = 2 + t * 1.35;
        const px = Math.cos(t + c.phase) * r;
        const py = Math.sin(t + c.phase) * r;
        if (t === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    });

    const ex = ox + exit.x * CELL + CELL / 2;
    const ey = oy + exit.y * CELL + CELL / 2;
    ctx.fillStyle = "#e6bd65";
    ctx.beginPath();
    ctx.arc(ex, ey, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#26190e";
    ctx.beginPath();
    ctx.arc(ex, ey, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe5a0";
    ctx.font = "bold 12px Arial";
    ctx.textAlign = "center";
    ctx.fillText("EXIT", ex, ey + 4);

    // Draw inclinometer tether & nodes anchored to the load.
    const px = ox + player.x * CELL + CELL / 2;
    const py = oy + player.y * CELL + CELL / 2;
    const bx = ox + bobB.x * CELL + CELL / 2;
    const by = oy + bobB.y * CELL + CELL / 2;
    ctx.strokeStyle = "#b8873c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(bx, by);
    ctx.stroke();

    [bobA, bobB].forEach((b, i) => {
      const x = ox + b.x * CELL + CELL / 2;
      const y = oy + b.y * CELL + CELL / 2;
      ctx.fillStyle = i ? "#78b8b0" : "#e5c16f";
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff0c7";
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    ctx.fillStyle = "#e7d1a6";
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#9c6c32";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "#332114";
    ctx.font = "bold 12px Arial";
    ctx.textAlign = "center";
    ctx.fillText("LOAD", px, py + 4);

    ctx.fillStyle = "#f1d49c";
    ctx.font = "bold 15px Arial";
    ctx.textAlign = "left";
    ctx.fillText("GRAVITY: " + gravityNames[gravity], 18, 22);
    ctx.fillStyle = "#b79a6a";
    ctx.font = "12px Arial";
    ctx.fillText(levelData[level - 1]?.name || "The Watch", 18, 42);
    if (lastMessage) {
      ctx.textAlign = "right";
      ctx.fillStyle = "#e2ad62";
      ctx.fillText(lastMessage, W - 18, 22);
    }
  }

  function selectLevel() {
    const grid = $("levelGrid");
    grid.innerHTML = "";
    const maxUnlocked = Math.max(unlocked, 1);
    for (let i = 1; i <= 20; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = String(i).padStart(2, "0");
      btn.disabled = i > maxUnlocked;
      if (completedLevels.has(i)) btn.classList.add("done");
      if (i === level) btn.classList.add("current");
      btn.title = levelData[i - 1].name;
      btn.addEventListener("click", () => newLevel(i));
      grid.appendChild(btn);
    }
    const prevState = state;
    state = "menu";
    showOverlay(
      "SELECT CHAMBER",
      `Choose an unlocked chamber (1–${maxUnlocked}). Clearing a chamber unlocks the next.`,
      "RESUME",
      () => {
        if (prevState === "playing") {
          state = "playing";
          $("levelGrid").classList.add("hidden");
          $("overlay").classList.add("hidden");
        } else {
          newLevel(level);
        }
      },
      true
    );
  }

  document.querySelectorAll("[data-move]").forEach(b => {
    b.addEventListener("click", () => move(b.dataset.move));
  });
  $("tiltLeft").addEventListener("click", () => tilt(-1));
  $("tiltRight").addEventListener("click", () => tilt(1));
  $("restart").addEventListener("click", () => newLevel(level));
  $("levels").addEventListener("click", selectLevel);

  window.addEventListener("keydown", e => {
    const map = {
      ArrowUp: "up", w: "up", W: "up",
      ArrowDown: "down", s: "down", S: "down",
      ArrowLeft: "left", a: "left", A: "left",
      ArrowRight: "right", d: "right", D: "right"
    };
    if (map[e.key]) {
      e.preventDefault();
      move(map[e.key]);
    }
    if (e.key === "q" || e.key === "Q") tilt(-1);
    if (e.key === "e" || e.key === "E") tilt(1);
    if (e.key === "r" || e.key === "R") newLevel(level);
  });

  loadProgress().finally(() => {
    resize();
    updateHud();
    showOverlay(
      "ENTER THE MECHANISM",
      "Balance the two inclinometer nodes and guide the load to the exit. Gravity rotates clockwise after every five actions.",
      "START LEVEL 1",
      () => newLevel(1)
    );
  });
})();
