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
})();
