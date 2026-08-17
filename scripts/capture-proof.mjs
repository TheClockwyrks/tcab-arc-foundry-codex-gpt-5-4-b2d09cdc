import { createReadStream, existsSync } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const proofDir = path.join(root, "proof");
let port = 4173;
let baseUrl = `http://127.0.0.1:${port}/`;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function startPreview() {
  const distDir = path.join(root, "dist");
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".png": "image/png",
    ".gif": "image/gif",
    ".json": "application/json",
    ".wav": "audio/wav",
    ".mid": "audio/midi",
    ".webm": "video/webm",
  };
  const server = createServer(async (req, res) => {
    const raw = decodeURIComponent((req.url ?? "/").split("?")[0]);
    let file = path.join(distDir, raw === "/" ? "index.html" : raw);
    try {
      const info = await stat(file).catch(() => null);
      if (info?.isDirectory()) file = path.join(file, "index.html");
      if (!existsSync(file)) file = path.join(distDir, "index.html");
      const ext = path.extname(file);
      res.writeHead(200, { "content-type": mime[ext] ?? "application/octet-stream" });
      createReadStream(file).pipe(res);
    } catch {
      res.writeHead(500);
      res.end("server error");
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (address && typeof address === "object") {
    port = address.port;
    baseUrl = `http://127.0.0.1:${port}/`;
  }
  return server;
}

async function withBrowser(fn, { recordVideo = false } = {}) {
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: recordVideo ? { dir: proofDir, size: { width: 1280, height: 720 } } : undefined,
  });
  const page = await context.newPage();
  page.on("pageerror", (err) => console.error("pageerror", err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error("console", msg.text());
  });
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  const result = await fn(page);
  await context.close();
  await browser.close();
  return result;
}

async function setupBoard(page) {
  await page.evaluate(async () => {
    const f = window.__foundry;
    const stepClear = (ticks = 1600) => f.step(ticks);
    const keepOne = (type, quality, col, row) => {
      f.setNextRoll(type, quality);
      f.placeRock(col, row);
      const tower = f.snapshot().towers.at(-1);
      f.keep(tower.id);
    };
    f.reset({ seed: 11 });
    f.startRun({ map: "substation", difficulty: "easy" });
    f.setCharge(999);
    f.setRefinement(5);
    keepOne("capacitor", 1, 8, 10);
    stepClear();
    keepOne("coil", 2, 12, 10);
    stepClear();
    keepOne("arcnode", 3, 16, 12);
    stepClear();
    keepOne("rectifier", 4, 20, 14);
    stepClear();
    keepOne("regulator", 2, 24, 10);
    stepClear();
    f.setWave(12);
    f.spawnUnit("cluster", { count: 12, wave: 12 });
    f.spawnUnit("slug", { count: 3, wave: 12 });
    f.spawnUnit("filament", { count: 2, wave: 12 });
    f.step(90);
  });
}

async function captureScreens() {
  await withBrowser(async (page) => {
    await page.screenshot({ path: path.join(proofDir, "title.png") });
  });

  await withBrowser(async (page) => {
    await setupBoard(page);
    await page.screenshot({ path: path.join(proofDir, "gameplay.png") });
  });

  await withBrowser(async (page) => {
    await page.evaluate(() => {
      const f = window.__foundry;
      f.reset({ seed: 3 });
      f.startRun({ map: "transformer", difficulty: "easy" });
      f.setIntegrity(1);
      f.spawnUnit("slug", { count: 1, wave: 1 });
      f.step(5000);
    });
    await page.screenshot({ path: path.join(proofDir, "game-over.png") });
  });
}

async function captureSystemsVideo() {
  const videoPath = await withBrowser(
    async (page) => {
      await page.evaluate(async () => {
        const f = window.__foundry;
        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        f.reset({ seed: 21 });
        f.startRun({ map: "substation", difficulty: "easy" });
        f.setCharge(999);
        f.setAutoStep(true);
        f.upgradeQuality();
        await sleep(350);
        f.setNextRoll("capacitor", 1);
        f.placeRock(8, 10);
        await sleep(300);
        f.setNextRoll("rectifier", 2);
        f.placeRock(12, 10);
        await sleep(300);
        let tower = f.snapshot().towers.at(-1);
        f.keep(tower.id);
        await sleep(2200);

        f.reset({ seed: 22 });
        f.startRun({ map: "switchyard", difficulty: "easy" });
        f.setCharge(999);
        f.setAutoStep(true);
        f.upgradeQuality();
        await sleep(300);
        f.upgradeQuality();
        await sleep(300);
        f.setNextRoll("coil", 1);
        f.placeRock(10, 10);
        await sleep(250);
        f.setNextRoll("capacitor", 1);
        f.placeRock(14, 10);
        await sleep(250);
        f.setNextRoll("choke", 1);
        f.placeRock(18, 10);
        await sleep(400);
        tower = f.snapshot().towers.find((t) => t.type === "coil");
        f.combine(tower.id);
        await sleep(2400);
      });
      await wait(500);
      const video = page.video();
      return await video.path();
    },
    { recordVideo: true },
  );
  await rename(videoPath, path.join(proofDir, "systems.webm"));
}

async function capturePressureVideo() {
  const videoPath = await withBrowser(
    async (page) => {
      await page.evaluate(async () => {
        const f = window.__foundry;
        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const stepClear = (ticks = 1500) => f.step(ticks);
        const keepOne = (type, quality, col, row) => {
          f.setNextRoll(type, quality);
          f.placeRock(col, row);
          const tower = f.snapshot().towers.at(-1);
          f.keep(tower.id);
        };
        f.reset({ seed: 31 });
        f.startRun({ map: "transformer", difficulty: "medium" });
        f.setCharge(999);
        f.setRefinement(7);
        keepOne("coil", 3, 10, 14);
        stepClear();
        keepOne("arcnode", 4, 18, 14);
        stepClear();
        keepOne("discharge", 3, 24, 12);
        stepClear();
        keepOne("rectifier", 4, 28, 16);
        stepClear();
        keepOne("regulator", 3, 14, 18);
        stepClear();
        f.setWave(24);
        f.setIntegrity(4);
        f.setAutoStep(true);
        f.spawnUnit("cluster", { count: 16, wave: 24 });
        f.spawnUnit("slug", { count: 4, wave: 24 });
        f.spawnUnit("filament", { count: 4, wave: 24 });
        f.spawnUnit("dynamo", { count: 1, wave: 24 });
        await sleep(5200);
      });
      await wait(500);
      const video = page.video();
      return await video.path();
    },
    { recordVideo: true },
  );
  await rename(videoPath, path.join(proofDir, "pressure.webm"));
}

async function main() {
  await rm(proofDir, { recursive: true, force: true });
  await mkdir(proofDir, { recursive: true });
  const preview = await startPreview();
  try {
    await captureScreens();
    await captureSystemsVideo();
    await capturePressureVideo();
  } finally {
    preview.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
