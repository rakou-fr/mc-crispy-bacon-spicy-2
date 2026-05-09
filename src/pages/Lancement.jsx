import React, { useState, useEffect, useRef } from 'react';

export default function Lancement() {
  const [running, setRunning] = useState(false);
  const [stats, setStats] = useState({ completed: 0, failed: 0, target: 10 });
  const [logs, setLogs] = useState([]);
  const [nextBot, setNextBot] = useState(null);
  const [config, setConfig] = useState(null);
  const logEndRef = useRef(null);

  useEffect(() => {
    loadInitial();
    const api = window.electron;
    if (!api) return;
    api.on('bot:status', ({ running: r }) => setRunning(r));
    api.on('stats:updated', s => setStats(s));
    api.on('log:new', entry => setLogs(prev => [entry, ...prev.slice(0, 199)]));
    api.on('bot:next', d => setNextBot(d));
  }, []);

  async function loadInitial() {
    const api = window.electron;
    if (!api) return;
    const [bs, s, l, c] = await Promise.all([
      api.getBotStatus(), api.getStats(), api.getLogs(50), api.getConfig(),
    ]);
    setRunning(bs?.running || false);
    setStats(s || { completed: 0, failed: 0, target: 10 });
    setLogs(l || []);
    setConfig(c);
  }

  const toggleBot = async () => {
    const api = window.electron;
    if (!api) return;
    if (running) {
      await api.stopBot();
    } else {
      if (!config?.restaurantId) {
        alert('⚠ Configurez le numéro de restaurant avant de lancer le bot.');
        return;
      }
      await api.startBot();
    }
  };

  const progress = Math.min(100, Math.round((stats.completed / (stats.target || 10)) * 100));

  return (
    <div className="p-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-800">Lancement</h1>
        <p className="text-sm text-gray-400 mt-0.5">Contrôle du bot et journaux en direct</p>
      </div>

      {/* Control panel */}
      <div className="grid grid-cols-3 gap-4">
        {/* Start/Stop */}
        <div className="card col-span-1 flex flex-col items-center justify-center gap-4 py-8">
          <div className={`w-16 h-16 flex items-center justify-center ${running ? 'bg-red-50' : 'bg-green-50'}`}>
            {running ? (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="#DA291C"><rect x="6" y="6" width="12" height="12" rx="1"/></svg>
            ) : (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="#27A737"><polygon points="6,4 20,12 6,20"/></svg>
            )}
          </div>
          <div className="text-center">
            <div className={`text-sm font-bold ${running ? 'text-red-600' : 'text-[#27A737]'}`}>
              {running ? 'Bot en cours' : 'Bot arrêté'}
            </div>
            {running && nextBot && (
              <Countdown nextAt={nextBot.nextAt} />
            )}
          </div>
          <button
            onClick={toggleBot}
            className={running ? 'btn-danger' : 'btn-primary'}
          >
            {running ? '⏹ Arrêter' : '▶ Démarrer'}
          </button>
        </div>

        {/* Stats live */}
        <div className="card col-span-2 space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <MiniStat label="Avis réussis" value={stats.completed} color="#27A737"/>
            <MiniStat label="Échecs" value={stats.failed} color="#DA291C"/>
            <MiniStat label="Objectif" value={stats.target} color="#FFC72C"/>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-gray-500">Progression journée</span>
              <span className="text-xs font-bold text-[#27A737]">{stats.completed}/{stats.target}</span>
            </div>
            <div className="h-3 bg-gray-100 overflow-hidden">
              <div
                className={`h-full bg-[#27A737] transition-all duration-700 ${running && progress < 100 ? 'progress-animated' : ''}`}
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="text-right text-xs text-gray-400 mt-1">{progress}%</div>
          </div>

          {config && (
            <div className="bg-gray-50 border border-gray-200 px-4 py-3 text-xs text-gray-600 grid grid-cols-2 gap-1">
              <span><strong>Restaurant:</strong> #{config.restaurantId || 'non configuré'}</span>
              <span><strong>Commande:</strong> {getOrderLabel(config.orderType)}</span>
              <span><strong>Plage:</strong> {config.schedule?.start} — {config.schedule?.end}</span>
              <span><strong>Intervalle:</strong> {config.schedule?.intervalMin}–{config.schedule?.intervalMax} min</span>
            </div>
          )}
        </div>
      </div>

      {/* Live logs */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <span className="font-semibold text-gray-800 text-sm">Journaux en direct</span>
          <div className="flex items-center gap-2">
            {running && <span className="flex items-center gap-1.5 text-xs text-[#27A737]"><span className="w-1.5 h-1.5 bg-[#27A737] rounded-full pulse-green"/>Live</span>}
            <button
              onClick={async () => { await window.electron?.clearLogs(); setLogs([]); }}
              className="text-xs text-gray-400 hover:text-gray-600 underline"
            >
              Effacer
            </button>
          </div>
        </div>

        <div className="bg-gray-900 h-72 overflow-y-auto font-mono text-xs" id="log-container">
          {logs.length === 0 ? (
            <div className="text-gray-500 p-3">Aucun journal. Démarrez le bot pour voir les événements.</div>
          ) : logs.map(log => (
            <LogLine key={log.id} log={log}/>
          ))}
          <div ref={logEndRef}/>
        </div>
      </div>
    </div>
  );
}

function LogLine({ log }) {
  const colors = { info: '#9E9E9E', success: '#27A737', warn: '#FFC72C', error: '#DA291C' };
  const prefixes = { info: '›', success: '✓', warn: '⚠', error: '✗' };
  const color = colors[log.level] || '#9E9E9E';
  const prefix = prefixes[log.level] || '›';
  const time = new Date(log.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <div className="flex gap-2 px-3 py-1.5 border-b border-gray-800 hover:bg-gray-800/50">
      <span className="text-gray-600 shrink-0">{time}</span>
      <span className="shrink-0 font-bold" style={{ color }}>{prefix}</span>
      <span className="text-gray-300">{log.message}</span>
      {log.detail && <span className="text-gray-600 ml-auto shrink-0">{log.detail}</span>}
    </div>
  );
}

function MiniStat({ label, value, color }) {
  return (
    <div className="bg-gray-50 border border-gray-200 p-3 text-center">
      <div className="text-2xl font-bold" style={{ color }}>{value}</div>
      <div className="text-xs text-gray-500 mt-0.5">{label}</div>
    </div>
  );
}

function Countdown({ nextAt }) {
  const [text, setText] = useState('');
  useEffect(() => {
    const tick = () => {
      const diff = new Date(nextAt) - new Date();
      if (diff <= 0) { setText('Bientôt...'); return; }
      const m = Math.floor(diff / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setText(`Prochain dans ${m}m ${String(s).padStart(2,'0')}s`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [nextAt]);
  return <div className="text-xs text-gray-400 mt-1">{text}</div>;
}

function getOrderLabel(v) {
  const map = { '1': 'Borne', '2': 'Comptoir', '3': 'Drive', '4': 'Guichet ext.', '5': 'McCafé', '6': 'Click&Collect app', '7': 'Click&Collect web' };
  return map[v] || '?';
}