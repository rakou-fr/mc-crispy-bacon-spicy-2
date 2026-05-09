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

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

let mainWindow;
let botRunning = false;
let botProcess = null;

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
    level, // 'info' | 'success' | 'warn' | 'error'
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

// Window controls
ipcMain.on('window:minimize', () => mainWindow.minimize());
ipcMain.on('window:maximize', () => { mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize(); });
ipcMain.on('window:close', () => mainWindow.close());

// Auth
ipcMain.handle('auth:verify', async (_, { id, password }) => {
  const crypto = require('crypto');
  const hash = crypto.createHash('sha256').update(password).digest('hex');
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${id}/hellomcdo-auth/main/auth.json`);
    const data = await res.json();
    return data.hash === hash;
  } catch {
    // Fallback: local credentials for dev
    const config = readJSON(CONFIG_FILE, {});
    if (config.devPassword) {
      return crypto.createHash('sha256').update(config.devPassword).digest('hex') === hash;
    }
    return false;
  }
});

// Config
ipcMain.handle('config:get', () => readJSON(CONFIG_FILE, {
  restaurantId: '',
  dailyTarget: 10,
  schedule: { start: '09:00', end: '21:00', intervalMin: 45, intervalMax: 90 },
  orderType: '1', // Borne = 1 par défaut
  devPassword: 'admin',
}));

ipcMain.handle('config:save', (_, config) => {
  writeJSON(CONFIG_FILE, config);
  appendLog('info', 'Configuration sauvegardée');
  return true;
});

// Stats
ipcMain.handle('stats:today', () => getOrInitStats());

// Logs
ipcMain.handle('logs:get', (_, limit = 200) => {
  const logs = readJSON(LOGS_FILE, []);
  return logs.slice(0, limit);
});
ipcMain.handle('logs:clear', () => { writeJSON(LOGS_FILE, []); return true; });

// History
ipcMain.handle('history:get', () => readJSON(HISTORY_FILE, []));

// Reports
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

// Bot control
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

// ─── Bot Logic ───────────────────────────────────────────────────────────────

async function runBotCycle(config) {
  const stats = getOrInitStats();
  stats.target = config.dailyTarget || 10;

  while (botRunning) {
    const freshStats = getOrInitStats();
    if (freshStats.completed >= (config.dailyTarget || 10)) {
      appendLog('success', `✅ Objectif journalier atteint (${freshStats.completed}/${config.dailyTarget})`);
      botRunning = false;
      mainWindow?.webContents.send('bot:status', { running: false });
      break;
    }

    // Check schedule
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

    // Random interval between surveys
    const min = (config.schedule?.intervalMin || 45) * 60 * 1000;
    const max = (config.schedule?.intervalMax || 90) * 60 * 1000;
    const wait = Math.floor(Math.random() * (max - min) + min);
    const waitMin = Math.round(wait / 60000);
    appendLog('info', `⏳ Prochain avis dans ~${waitMin} minutes`);
    mainWindow?.webContents.send('bot:next', { nextIn: wait, nextAt: new Date(Date.now() + wait).toISOString() });
    await sleep(wait);
  }
}

async function runSurvey(config) {
  let puppeteer, browser, page;
  const startTime = Date.now();

  try {
    puppeteer = require('puppeteer');
    browser = await puppeteer.launch({
      headless: false,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });
    page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    await page.setViewport({ width: 1280, height: 800 });

    // PAGE 1 — Intro
    appendLog('info', '📄 Page 1/9 - Introduction');
    await page.goto('https://survey2.medallia.eu/?hellomcdo', { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(1500, 3000);
    await page.click('[data-action="forward_main-pager"], button[name="forward_main-pager"], input[name="forward_main-pager"]');
    await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 });

    // PAGE 2 — Âge (15-24 ans = formValue 2)
    appendLog('info', '📄 Page 2/9 - Âge');
    await randomDelay(800, 1500);
    await page.click('input[name="onf_q_mc_q_age"][value="2"]');
    await randomDelay(500, 1000);
    await page.click('[name="forward_main-pager"]');
    await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 });

    // PAGE 3 — Date, heure, n° restaurant
    appendLog('info', '📄 Page 3/9 - Infos ticket');
    await randomDelay(800, 1500);
    const today = new Date();
    const yearMonth = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}`;
    const day = today.getDate();
    await page.select('select[name="cal_q_mc_q_dateYearMonth"]', yearMonth).catch(() => {});
    await randomDelay(300, 600);
    await page.select('select[name="cal_q_mc_q_dateDay"]', String(day)).catch(() => {});
    // Heure aléatoire entre 11h-13h ou 18h-20h
    const hours = Math.random() > 0.5
      ? String(Math.floor(Math.random() * 3) + 11)
      : String(Math.floor(Math.random() * 3) + 18);
    const minutes = ['00', '15', '30', '45'][Math.floor(Math.random() * 4)];
    await page.type('input[name*="time"], input[name*="heure"]', `${hours}:${minutes}`).catch(() => {});
    // Numéro de restaurant
    if (config.restaurantId) {
      await page.type('input[name*="restaurant"], input[name*="store"]', config.restaurantId).catch(() => {});
    }
    await randomDelay(500, 1000);
    await page.click('[name="forward_main-pager"]');
    await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 });

    // PAGE 4 — Lieu de commande (Borne = 1)
    appendLog('info', '📄 Page 4/9 - Lieu de commande');
    await randomDelay(800, 1500);
    const orderType = config.orderType || '1';
    await page.click(`input[name="onf_q_where_did_you_place_your_order"][value="${orderType}"]`);
    await randomDelay(500, 1000);
    await page.click('[name="forward_main-pager"]');
    await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 });

    // (Pages 5-6 intermédiaires — skip si présentes)
    // PAGE 5 — Satisfaction globale (Très satisfait = 1)
    appendLog('info', '📄 Page 5/9 - Satisfaction globale');
    await randomDelay(1000, 2000);
    await page.click('input[name="onf_q_feedback_m_based_upon_this_visit_to_this_6"][value="1"]').catch(() => {});
    await randomDelay(500, 1000);
    await page.click('[name="forward_main-pager"]').catch(() => {});
    await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }).catch(() => {});

    // PAGE 6 — Grille qualité (tout à 1 = meilleure note)
    appendLog('info', '📄 Page 6/9 - Grille qualité');
    await randomDelay(1000, 2000);
    const grids = [
      'onf_q_mc_q_friendliness_crew',
      'onf_q_mc_q_quality_of_food_and_drink',
      'onf_q_feedback_m_the_exterior_aspect_of_the_res',
      'onf_q_mc_q_speed_service',
    ];
    for (const g of grids) {
      await page.click(`input[name="${g}"][value="1"]`).catch(() => {});
      await randomDelay(200, 400);
    }
    await randomDelay(500, 1000);
    await page.click('[name="forward_main-pager"]').catch(() => {});
    await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }).catch(() => {});

    // PAGE 7 — Commande exacte ? (Oui = 1)
    appendLog('info', '📄 Page 7/9 - Commande exacte');
    await randomDelay(800, 1500);
    await page.click('input[name="onf_q_feedback_m_was_your_order_accurate"][value="1"]').catch(() => {});
    await randomDelay(500, 1000);
    await page.click('[name="forward_main-pager"]').catch(() => {});
    await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }).catch(() => {});

    // PAGE 8 — Problème ? (Non = 2)
    appendLog('info', '📄 Page 8/9 - Problème rencontré');
    await randomDelay(800, 1500);
    await page.click('input[name="onf_q_feedback_m_did_you_experience_a_problem_d"][value="2"]').catch(() => {});
    await randomDelay(500, 1000);

    // Finish button on this page (finishButton)
    await page.click('[name="forward_main-pager"]').catch(() => {});
    await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }).catch(() => {});

    // Confirmation page
    appendLog('info', '📄 Page 9/9 - Confirmation');
    const finalUrl = page.url();
    const finalContent = await page.content();
    const success = finalContent.includes('remercions') || finalContent.includes('participation') || finalContent.includes('100%');

    await browser.close();
    return { success, duration: Date.now() - startTime };

  } catch (err) {
    if (browser) await browser.close().catch(() => {});
    return { success: false, error: err.message, duration: Date.now() - startTime };
  }
}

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