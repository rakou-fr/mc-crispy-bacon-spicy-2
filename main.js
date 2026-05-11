const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
const DATA_DIR = path.join(app.getPath('userData'), 'hellomcdo-data');
const STATS_FILE = path.join(DATA_DIR, 'stats.json');
const LOGS_FILE = path.join(DATA_DIR, 'logs.json');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const REPORTS_FILE = path.join(DATA_DIR, 'reports.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

let mainWindow;
let botRunning = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#FFFFFF',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

// ─── Helpers ────────────────────────────────────────────────────────────────

function readJSON(file, fallback = {}) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return fallback; }
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

function appendLog(level, message, detail = '') {
  const logs = readJSON(LOGS_FILE, []);
  const entry = {
    id: Date.now(),
    timestamp: new Date().toISOString(),
    level,
    message,
    detail,
  };
  logs.unshift(entry);
  if (logs.length > 1000) logs.splice(1000);
  writeJSON(LOGS_FILE, logs);
  mainWindow?.webContents.send('log:new', entry);
}

function getOrInitStats() {
  const today = new Date().toISOString().split('T')[0];
  let stats = readJSON(STATS_FILE, {});
  if (stats.date !== today) {
    stats = { date: today, completed: 0, failed: 0, target: 0, lastRun: null, runningTime: 0 };
    writeJSON(STATS_FILE, stats);
  }
  return stats;
}

// ─── IPC Handlers ───────────────────────────────────────────────────────────

ipcMain.on('window:minimize', () => mainWindow.minimize());
ipcMain.on('window:maximize', () => { mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize(); });
ipcMain.on('window:close', () => mainWindow.close());

ipcMain.handle('auth:verify', async (_, { id, password }) => {
  const crypto = require('crypto');
  const hash = crypto.createHash('sha256').update(password).digest('hex');
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${id}/hellomcdo-auth/main/auth.json`);
    const data = await res.json();
    return data.hash === hash;
  } catch {
    const config = readJSON(CONFIG_FILE, {});
    if (config.devPassword) {
      return crypto.createHash('sha256').update(config.devPassword).digest('hex') === hash;
    }
    return false;
  }
});

ipcMain.handle('config:get', () => readJSON(CONFIG_FILE, {
  restaurantId: '',
  dailyTarget: 10,
  schedule: { start: '09:00', end: '21:00', intervalMin: 45, intervalMax: 90 },
  orderType: '1',
  devPassword: 'admin',
}));

ipcMain.handle('config:save', (_, config) => {
  writeJSON(CONFIG_FILE, config);
  appendLog('info', 'Configuration sauvegardée');
  return true;
});

ipcMain.handle('stats:today', () => getOrInitStats());
ipcMain.handle('logs:get', (_, limit = 200) => readJSON(LOGS_FILE, []).slice(0, limit));
ipcMain.handle('logs:clear', () => { writeJSON(LOGS_FILE, []); return true; });
ipcMain.handle('history:get', () => readJSON(HISTORY_FILE, []));
ipcMain.handle('reports:get', () => readJSON(REPORTS_FILE, []));

ipcMain.handle('reports:generate', () => {
  const history = readJSON(HISTORY_FILE, []);
  const now = new Date();
  const report = {
    id: Date.now(),
    generatedAt: now.toISOString(),
    period: `${new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('fr-FR')} - ${now.toLocaleDateString('fr-FR')}`,
    totalCompleted: history.filter(h => h.status === 'success').length,
    totalFailed: history.filter(h => h.status === 'error').length,
    byDay: buildDailyStats(history),
  };
  const reports = readJSON(REPORTS_FILE, []);
  reports.unshift(report);
  writeJSON(REPORTS_FILE, reports);
  return report;
});

function buildDailyStats(history) {
  const map = {};
  history.forEach(h => {
    const d = h.date || h.timestamp?.split('T')[0];
    if (!d) return;
    if (!map[d]) map[d] = { date: d, success: 0, failed: 0 };
    if (h.status === 'success') map[d].success++;
    else map[d].failed++;
  });
  return Object.values(map).sort((a, b) => b.date.localeCompare(a.date));
}

ipcMain.handle('bot:start', async () => {
  if (botRunning) return { ok: false, message: 'Bot déjà en cours' };
  botRunning = true;
  const config = readJSON(CONFIG_FILE, {});
  appendLog('info', '🚀 Bot démarré', `Restaurant: ${config.restaurantId} | Objectif: ${config.dailyTarget}`);
  mainWindow?.webContents.send('bot:status', { running: true });
  runBotCycle(config);
  return { ok: true };
});

ipcMain.handle('bot:stop', () => {
  botRunning = false;
  appendLog('warn', '⏹ Bot arrêté manuellement');
  mainWindow?.webContents.send('bot:status', { running: false });
  return { ok: true };
});

ipcMain.handle('bot:status', () => ({ running: botRunning }));

// ─── Bot Loop ────────────────────────────────────────────────────────────────

async function runBotCycle(config) {
  while (botRunning) {
    const freshStats = getOrInitStats();
    if (freshStats.completed >= (config.dailyTarget || 10)) {
      appendLog('success', `✅ Objectif journalier atteint (${freshStats.completed}/${config.dailyTarget})`);
      botRunning = false;
      mainWindow?.webContents.send('bot:status', { running: false });
      break;
    }

    const now = new Date();
    const [startH, startM] = (config.schedule?.start || '09:00').split(':').map(Number);
    const [endH, endM] = (config.schedule?.end || '21:00').split(':').map(Number);
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    if (currentMinutes < startMinutes || currentMinutes > endMinutes) {
      appendLog('info', `⏰ Hors plage horaire (${config.schedule?.start}-${config.schedule?.end}), pause 5min`);
      await sleep(5 * 60 * 1000);
      continue;
    }

    appendLog('info', `▶ Lancement d'un avis (${freshStats.completed + 1}/${config.dailyTarget})`);

    try {
      const result = await runSurvey(config);
      if (result.success) {
        appendLog('success', `✅ Avis soumis avec succès`, `Durée: ${result.duration}ms`);
        recordHistory('success', config.restaurantId);
        updateStats('completed');
        mainWindow?.webContents.send('stats:updated', getOrInitStats());
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      appendLog('error', `❌ Échec de l'avis`, err.message);
      recordHistory('error', config.restaurantId, err.message);
      updateStats('failed');
      mainWindow?.webContents.send('stats:updated', getOrInitStats());
    }

    const min = (config.schedule?.intervalMin || 45) * 60 * 1000;
    const max = (config.schedule?.intervalMax || 90) * 60 * 1000;
    const wait = Math.floor(Math.random() * (max - min) + min);
    const waitMin = Math.round(wait / 60000);
    appendLog('info', `⏳ Prochain avis dans ~${waitMin} minutes`);
    mainWindow?.webContents.send('bot:next', { nextIn: wait, nextAt: new Date(Date.now() + wait).toISOString() });
    await sleep(wait);
  }
}

// ─── Survey ──────────────────────────────────────────────────────────────────

async function runSurvey(config) {
  let browser;
  const startTime = Date.now();

  // Helper : cliquer sur un bouton de navigation ET attendre la page suivante
  // Doit être appelé avec Promise.all pour éviter les race conditions
  async function goNext(page) {
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 20000 }),
      page.click('button[name="forward_main-pager"]'),
    ]);
    await randomDelay(600, 1200);
  }

  // Helper : tenter un click sur un sélecteur, sans planter si absent
  async function tryClick(page, selector) {
    try { await page.click(selector); } catch { /* champ absent sur ce parcours */ }
  }

  // Helper : tenter un type sur un sélecteur
  async function tryType(page, selector, text) {
    try {
      await page.click(selector, { clickCount: 3 }); // sélectionner le contenu existant
      await page.type(selector, String(text));
    } catch { /* champ absent */ }
  }

  try {
    const puppeteer = require('puppeteer');
    browser = await puppeteer.launch({
      headless: false,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });
    const page = await browser.newPage();
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    );
    await page.setViewport({ width: 1280, height: 800 });

    // ── PAGE 1 : Introduction ──────────────────────────────────────────────
    appendLog('info', '📄 Page 1 — Introduction');
    await page.goto('https://survey2.medallia.eu/?hellomcdo', {
      waitUntil: 'networkidle2',
      timeout: 30000,
    });
    await randomDelay(1500, 3000);
    // Bouton "Commencer l'enquête" (id=buttonBegin)
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 20000 }),
      page.click('#buttonBegin'),
    ]);
    await randomDelay(800, 1500);

    // ── PAGE 2 : Âge ─────────────────────────────────────────────────────
    appendLog('info', '📄 Page 2 — Âge');
    // value="2" = "Entre 15 et 24 ans"
    await page.click('input[name="onf_q_mc_q_age"][value="2"]');
    await randomDelay(500, 900);
    await goNext(page);

    // ── PAGE 3 : Date / Heure / N° restaurant ────────────────────────────
    appendLog('info', '📄 Page 3 — Infos ticket');

    // Heure actuelle décalée de -5 à -20 minutes (simule une visite récente)
    const now = new Date();
    const offsetMinutes = Math.floor(Math.random() * 16) + 5; // entre 5 et 20 min
    const visitTime = new Date(now.getTime() - offsetMinutes * 60 * 1000);

    const dd = String(visitTime.getDate()).padStart(2, '0');
    const mm = String(visitTime.getMonth() + 1).padStart(2, '0');
    const yyyy = String(visitTime.getFullYear());
    const dateStr = `${dd}/${mm}/${yyyy}`; // format DD/MM/YYYY attendu par Medallia

    const hourStr = String(visitTime.getHours()).padStart(2, '0');
    const minuteStr = String(visitTime.getMinutes()).padStart(2, '0');

    // ── Date : champ texte DD/MM/YYYY ──
    // Attendre que le champ de date soit présent (rendu par React)
    await page.waitForSelector('input[name="cal_q_mc_q_date"]', { timeout: 10000 });
    await page.click('input[name="cal_q_mc_q_date"]');
    await randomDelay(300, 500);
    // Vider le champ puis taper la date caractère par caractère
    await page.keyboard.down('Control');
    await page.keyboard.press('a');
    await page.keyboard.up('Control');
    await page.keyboard.press('Backspace');
    await page.type('input[name="cal_q_mc_q_date"]', dateStr, { delay: 80 });
    await randomDelay(400, 700);

    // ── Heure ──
    await page.waitForSelector('input[name="spl_rng_q_mc_q_hour"]', { timeout: 10000 });
    await page.click('input[name="spl_rng_q_mc_q_hour"]', { clickCount: 3 });
    await page.keyboard.press('Backspace');
    await page.type('input[name="spl_rng_q_mc_q_hour"]', hourStr, { delay: 80 });
    await randomDelay(300, 500);

    // ── Minute ──
    await page.waitForSelector('input[name="spl_rng_q_mc_q_minute"]', { timeout: 10000 });
    await page.click('input[name="spl_rng_q_mc_q_minute"]', { clickCount: 3 });
    await page.keyboard.press('Backspace');
    await page.type('input[name="spl_rng_q_mc_q_minute"]', minuteStr, { delay: 80 });
    await randomDelay(300, 500);

    // ── Numéro de restaurant ──
    if (config.restaurantId) {
      await page.waitForSelector('input[name="spl_rng_q_mc_q_idrestaurant"]', { timeout: 10000 });
      await page.click('input[name="spl_rng_q_mc_q_idrestaurant"]', { clickCount: 3 });
      await page.keyboard.press('Backspace');
      await page.type('input[name="spl_rng_q_mc_q_idrestaurant"]', String(config.restaurantId), { delay: 100 });
    }

    await randomDelay(500, 900);
    await goNext(page);

    // ── PAGE 4 : Lieu de commande ─────────────────────────────────────────
    appendLog('info', '📄 Page 4 — Lieu de commande');
    const orderType = config.orderType || '1'; // 1 = borne
    await page.click(`input[name="onf_q_where_did_you_place_your_order"][value="${orderType}"]`);
    await randomDelay(500, 900);
    await goNext(page);

    // ── PAGE 5 : Satisfaction globale + textarea raison ───────────────────
    appendLog('info', '📄 Page 5 — Satisfaction globale');
    // value="1" = meilleure note (Très satisfait)
    await tryClick(page, 'input[name="onf_q_feedback_m_based_upon_this_visit_to_this_6"][value="1"]');
    await randomDelay(400, 800);

    // FIX : le textarea est obligatoire si la note est excellente, il faut le remplir
    const positiveComments = [
      'Très bon service, commande rapide et correcte.',
      'Personnel accueillant, restaurant propre, je reviendrai.',
      'Excellent repas, tout était conforme à ma commande.',
      'Service rapide et efficace, produits de qualité.',
      'Très satisfait de ma visite, rien à redire.',
    ];
    const comment = positiveComments[Math.floor(Math.random() * positiveComments.length)];
    try {
      await page.waitForSelector('textarea[name="spl_q_feedback_m_why_are_you_saying_this"]', { timeout: 3000 });
      await page.click('textarea[name="spl_q_feedback_m_why_are_you_saying_this"]');
      await page.type('textarea[name="spl_q_feedback_m_why_are_you_saying_this"]', comment, { delay: 40 });
      await randomDelay(300, 600);
    } catch { /* le textarea peut être absent selon la note */ }

    await randomDelay(500, 900);
    await goNext(page);

    // ── PAGE 6 : Grille qualité (6 critères, 1 = meilleure note) ─────────
    appendLog('info', '📄 Page 6 — Grille qualité');
    // FIX : 4 vrais noms de champs confirmés par les pages capturées
    const grids = [
      'onf_q_mc_q_quality_of_food_and_drink',
      'onf_q_feedback_m_the_exterior_aspect_of_the_res',
      'onf_q_mc_q_speed_service',
      'onf_q_mc_q_friendliness_crew',
    ];
    for (const g of grids) {
      await tryClick(page, `input[name="${g}"][value="1"]`);
      await randomDelay(200, 450);
    }
    await randomDelay(500, 900);
    await goNext(page);

    // ── PAGE 7 : Commande exacte ? ────────────────────────────────────────
    appendLog('info', '📄 Page 7 — Commande exacte');
    // value="1" = Oui
    await tryClick(page, 'input[name="onf_q_feedback_m_was_your_order_accurate"][value="1"]');
    await randomDelay(500, 900);
    await goNext(page);

    // ── PAGE 8 : Problème rencontré ? ─────────────────────────────────────
    appendLog('info', '📄 Page 8 — Problème rencontré');
    // value="2" = Non
    await tryClick(page, 'input[name="onf_q_feedback_m_did_you_experience_a_problem_d"][value="2"]');
    await randomDelay(500, 900);
    await goNext(page);

    // ── PAGE 9 : Confirmation ─────────────────────────────────────────────
    appendLog('info', '📄 Page 9 — Confirmation');
    const finalContent = await page.content();
    const success =
      finalContent.includes('remercions') ||
      finalContent.includes('participation') ||
      finalContent.includes('100%') ||
      finalContent.includes('terminé');

    await browser.close();
    return { success, duration: Date.now() - startTime };

  } catch (err) {
    if (browser) await browser.close().catch(() => {});
    return { success: false, error: err.message, duration: Date.now() - startTime };
  }
}

// ─── Utilities ───────────────────────────────────────────────────────────────

function recordHistory(status, restaurantId, error = null) {
  const history = readJSON(HISTORY_FILE, []);
  history.unshift({
    id: Date.now(),
    timestamp: new Date().toISOString(),
    date: new Date().toISOString().split('T')[0],
    status,
    restaurantId,
    error,
  });
  if (history.length > 5000) history.splice(5000);
  writeJSON(HISTORY_FILE, history);
}

function updateStats(field) {
  const stats = getOrInitStats();
  stats[field] = (stats[field] || 0) + 1;
  stats.lastRun = new Date().toISOString();
  writeJSON(STATS_FILE, stats);
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function randomDelay(min, max) { return sleep(Math.floor(Math.random() * (max - min) + min)); }