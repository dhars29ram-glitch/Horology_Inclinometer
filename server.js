const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const SAVE_FILE = path.join(DATA_DIR, "progress.json");

app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "public")));

app.use((err, _req, res, next) => {
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON payload" });
  }
  return next(err);
});

function readProgress() {
  try {
    if (!fs.existsSync(SAVE_FILE)) return {};
    const raw = fs.readFileSync(SAVE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    console.error("Could not read progress file:", error.message);
    return {};
  }
}

function writeProgress(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temp = `${SAVE_FILE}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(temp, JSON.stringify(data, null, 2));
    fs.renameSync(temp, SAVE_FILE);
  } catch (error) {
    try {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    } catch (_cleanupErr) {
      // Ignore cleanup failures.
    }
    throw error;
  }
}

app.get("/api/health", (_req, res) => res.json({ ok: true, game: "Horology Inclinometer" }));

app.get("/api/progress", (_req, res) => res.json(readProgress()));

app.post("/api/progress", (req, res) => {
  const { playerId, level, score, completed } = req.body || {};
  if (typeof playerId !== "string" || !/^[a-zA-Z0-9_-]{1,40}$/.test(playerId)) {
    return res.status(400).json({ error: "Invalid playerId" });
  }
  if (
    !Number.isInteger(level) ||
    level < 1 ||
    level > 20 ||
    !Number.isFinite(score) ||
    score < 0 ||
    typeof completed !== "boolean"
  ) {
    return res.status(400).json({ error: "Invalid progress data" });
  }

  const all = readProgress();
  const old = all[playerId] || { unlockedLevel: 1, bestScore: 0, completedLevels: [] };
  const completedLevels = new Set(Array.isArray(old.completedLevels) ? old.completedLevels : []);
  if (completed) completedLevels.add(level);

  all[playerId] = {
    unlockedLevel: Math.min(20, Math.max(old.unlockedLevel || 1, completed ? level + 1 : level)),
    bestScore: Math.max(old.bestScore || 0, Math.floor(score)),
    completedLevels: [...completedLevels].sort((a, b) => a - b)
  };

  try {
    writeProgress(all);
    return res.json(all[playerId]);
  } catch (error) {
    console.error("Could not save progress:", error.message);
    return res.status(500).json({ error: "Could not save progress" });
  }
});

app.use("/api", (_req, res) => res.status(404).json({ error: "API route not found" }));

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, () => console.log(`Horology Inclinometer running at http://localhost:${PORT}`));
