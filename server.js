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
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, () => console.log(`Horology Inclinometer running at http://localhost:${PORT}`));
