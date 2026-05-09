import React, { useState, useEffect } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, Cell } from 'recharts';

export default function Dashboard() {
  const [stats, setStats] = useState({ completed: 0, failed: 0, target: 10, lastRun: null });
  const [botStatus, setBotStatus] = useState({ running: false });
  const [nextBot, setNextBot] = useState(null);
  const [history, setHistory] = useState([]);
  const [countdown, setCountdown] = useState('');

  useEffect(() => {
    loadData();
    const api = window.electron;
    if (!api) return;
    api.on('stats:updated', (s) => setStats(s));
    api.on('bot:status', (s) => setBotStatus(s));
    api.on('bot:next', (d) => setNextBot(d));
  }, []);

  // Countdown timer
  useEffect(() => {
    if (!nextBot?.nextAt) return;
    const tick = () => {
      const diff = new Date(nextBot.nextAt) - new Date();
      if (diff <= 0) { setCountdown('Bientôt...'); return; }
      const m = Math.floor(diff / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setCountdown(`${m}m ${String(s).padStart(2,'0')}s`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [nextBot]);

  async function loadData() {
    const api = window.electron;
    if (!api) return;
    const [s, bs, h] = await Promise.all([
      api.getStats(),
      api.getBotStatus(),
      api.getHistory(),
    ]);
    setStats(s || { completed: 0, failed: 0, target: 10 });
    setBotStatus(bs || { running: false });
    setHistory(h || []);
  }

  const successRate = stats.completed + stats.failed > 0
    ? Math.round((stats.completed / (stats.completed + stats.failed)) * 100)
    : 0;

  const progress = Math.min(100, Math.round((stats.completed / (stats.target || 10)) * 100));

  // Build hourly chart from today's history
  const today = new Date().toISOString().split('T')[0];
  const todayHistory = history.filter(h => h.date === today);
  const hourlyData = Array.from({ length: 24 }, (_, i) => ({
    hour: `${String(i).padStart(2,'0')}h`,
    avis: todayHistory.filter(h => new Date(h.timestamp).getHours() === i).length,
  })).filter((_, i) => i >= 7 && i <= 22);

  // Last 7 days chart
  const weekData = buildWeekData(history);

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-800">Tableau de bord</h1>
          <p className="text-sm text-gray-400 mt-0.5">{new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
        </div>
        <div className={`flex items-center gap-2 px-3 py-1.5 text-sm font-medium ${botStatus.running ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
          <span className={`w-2 h-2 rounded-full ${botStatus.running ? 'bg-green-500 pulse-green' : 'bg-gray-400'}`}/>
          {botStatus.running ? 'Bot actif' : 'Bot inactif'}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-4 gap-4">
        <KPICard
          label="Avis du jour"
          value={stats.completed}
          sub={`Objectif: ${stats.target}`}
          color="#27A737"
          icon="✅"
        />
        <KPICard
          label="Taux de réussite"
          value={`${successRate}%`}
          sub={`${stats.failed} échec${stats.failed > 1 ? 's' : ''}`}
          color={successRate >= 80 ? '#27A737' : '#DA291C'}
          icon="📊"
        />
        <KPICard
          label="Progression"
          value={`${progress}%`}
          sub={`${stats.completed}/${stats.target} avis`}
          color="#FFC72C"
          icon="🎯"
          isProgress
          progress={progress}
        />
        <KPICard
          label="Prochain avis"
          value={botStatus.running ? (countdown || '—') : '—'}
          sub={botStatus.running ? 'En cours...' : 'Bot arrêté'}
          color="#27A737"
          icon="⏱"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-2 gap-4">
        {/* Hourly today */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <span className="font-semibold text-gray-800 text-sm">Activité aujourd'hui</span>
            <span className="text-xs text-gray-400">{todayHistory.length} avis soumis</span>
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={hourlyData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
              <XAxis dataKey="hour" tick={{ fontSize: 10, fill: '#9E9E9E' }} axisLine={false} tickLine={false}/>
              <YAxis tick={{ fontSize: 10, fill: '#9E9E9E' }} axisLine={false} tickLine={false} allowDecimals={false}/>
              <Tooltip contentStyle={{ fontSize: 12, border: '1px solid #E0E0E0', borderRadius: 0 }} cursor={{ fill: '#F0F0F0' }}/>
              <Bar dataKey="avis" radius={0}>
                {hourlyData.map((_, i) => <Cell key={i} fill="#27A737"/>)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* 7-day trend */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <span className="font-semibold text-gray-800 text-sm">Tendance 7 jours</span>
            <span className="text-xs text-gray-400">{weekData.reduce((a, d) => a + d.success, 0)} total</span>
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <AreaChart data={weekData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="greenGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#27A737" stopOpacity={0.15}/>
                  <stop offset="95%" stopColor="#27A737" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#9E9E9E' }} axisLine={false} tickLine={false}/>
              <YAxis tick={{ fontSize: 10, fill: '#9E9E9E' }} axisLine={false} tickLine={false} allowDecimals={false}/>
              <Tooltip contentStyle={{ fontSize: 12, border: '1px solid #E0E0E0', borderRadius: 0 }}/>
              <Area type="monotone" dataKey="success" stroke="#27A737" strokeWidth={2} fill="url(#greenGrad)" dot={{ fill: '#27A737', r: 3 }}/>
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recent activity */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <span className="font-semibold text-gray-800 text-sm">Activité récente</span>
          <span className="text-xs text-gray-400">10 dernières entrées</span>
        </div>
        <div className="space-y-0 divide-y divide-gray-100">
          {history.slice(0, 10).length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">Aucune activité enregistrée</p>
          ) : history.slice(0, 10).map(h => (
            <div key={h.id} className="flex items-center gap-3 py-2.5">
              <span className={h.status === 'success' ? 'badge-success' : 'badge-error'}>
                {h.status === 'success' ? '✓ OK' : '✗ ERR'}
              </span>
              <span className="text-xs text-gray-500 font-mono">
                {new Date(h.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
              <span className="text-xs text-gray-600 flex-1">{h.status === 'success' ? 'Avis soumis avec succès' : h.error || 'Erreur inconnue'}</span>
              {h.restaurantId && <span className="text-xs text-gray-400">Resto #{h.restaurantId}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function KPICard({ label, value, sub, color, icon, isProgress, progress }) {
  return (
    <div className="stat-card">
      <div className="flex items-center justify-between">
        <span className="label">{label}</span>
        <span className="text-base">{icon}</span>
      </div>
      <div className="text-2xl font-bold mt-1" style={{ color }}>{value}</div>
      <div className="text-xs text-gray-400">{sub}</div>
      {isProgress && (
        <div className="mt-2 h-1.5 bg-gray-100 overflow-hidden">
          <div
            className="h-full transition-all duration-500"
            style={{ width: `${progress}%`, background: color }}
          />
        </div>
      )}
    </div>
  );
}

function buildWeekData(history) {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    const dayHistory = history.filter(h => h.date === dateStr);
    days.push({
      label: d.toLocaleDateString('fr-FR', { weekday: 'short' }),
      success: dayHistory.filter(h => h.status === 'success').length,
      failed: dayHistory.filter(h => h.status === 'error').length,
    });
  }
  return days;
}