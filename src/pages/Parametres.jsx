import React, { useState, useEffect } from 'react';

const ORDER_TYPES = [
  { value: '1', label: 'Borne de commande' },
  { value: '2', label: 'Comptoir' },
  { value: '3', label: 'Drive' },
  { value: '4', label: 'Guichet extérieur' },
  { value: '5', label: 'McCafé' },
  { value: '6', label: 'Click & Collect (app McDo+)' },
  { value: '7', label: 'Click & Collect (site web)' },
];

const DEFAULT_CONFIG = {
  restaurantId: '0206',
  dailyTarget: 10,
  schedule: { start: '09:00', end: '21:00', intervalMin: 45, intervalMax: 90 },
  orderType: '1',
  devPassword: '',
};

export default function Parametres() {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    window.electron?.getConfig().then(c => { if (c) setConfig({ ...DEFAULT_CONFIG, ...c }); });
  }, []);

  const update = (path, value) => {
    setConfig(prev => {
      const next = { ...prev };
      const keys = path.split('.');
      let cur = next;
      for (let i = 0; i < keys.length - 1; i++) cur = cur[keys[i]] = { ...cur[keys[i]] };
      cur[keys[keys.length - 1]] = value;
      return next;
    });
    setSaved(false);
  };

  const save = async () => {
    setError('');
    if (!config.restaurantId.trim()) { setError('Le numéro de restaurant est obligatoire.'); return; }
    if (config.dailyTarget < 1 || config.dailyTarget > 100) { setError('Objectif entre 1 et 100.'); return; }
    if (config.schedule.intervalMin >= config.schedule.intervalMax) { setError('L\'intervalle minimum doit être < maximum.'); return; }
    await window.electron?.saveConfig(config);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="p-6 max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-800">Paramètres</h1>
        <p className="text-sm text-gray-400 mt-0.5">Configuration de l'automatisation</p>
      </div>

      {/* Restaurant */}
      <Section title="Restaurant" icon="🏪">
        <FormRow label="Numéro de restaurant" hint="Visible sur le ticket de caisse">
          <input
            type="text"
            value={config.restaurantId}
            onChange={e => update('restaurantId', e.target.value)}
            placeholder="Ex: 1234"
            className="input-field max-w-xs"
            maxLength={10}
          />
        </FormRow>

        <FormRow label="Type de commande par défaut" hint="Renseigné automatiquement à chaque avis">
          <select
            value={config.orderType}
            onChange={e => update('orderType', e.target.value)}
            className="input-field max-w-xs"
          >
            {ORDER_TYPES.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </FormRow>
      </Section>

      {/* Planning */}
      <Section title="Planning" icon="📅">
        <FormRow label="Objectif journalier" hint="Nombre d'avis à soumettre par jour">
          <div className="flex items-center gap-3">
            <input
              type="number"
              value={config.dailyTarget}
              onChange={e => update('dailyTarget', parseInt(e.target.value) || 1)}
              className="input-field w-24 text-center"
              min={1} max={100}
            />
            <span className="text-sm text-gray-500">avis/jour</span>
          </div>
        </FormRow>

        <FormRow label="Plage horaire" hint="Le bot n'agit que dans cette fenêtre">
          <div className="flex items-center gap-2">
            <input
              type="time"
              value={config.schedule.start}
              onChange={e => update('schedule.start', e.target.value)}
              className="input-field w-32"
            />
            <span className="text-gray-400 text-sm">→</span>
            <input
              type="time"
              value={config.schedule.end}
              onChange={e => update('schedule.end', e.target.value)}
              className="input-field w-32"
            />
          </div>
        </FormRow>

        <FormRow label="Intervalle entre avis" hint="Délai aléatoire pour paraître naturel">
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={config.schedule.intervalMin}
              onChange={e => update('schedule.intervalMin', parseInt(e.target.value) || 30)}
              className="input-field w-24 text-center"
              min={10} max={300}
            />
            <span className="text-gray-400 text-sm">à</span>
            <input
              type="number"
              value={config.schedule.intervalMax}
              onChange={e => update('schedule.intervalMax', parseInt(e.target.value) || 90)}
              className="input-field w-24 text-center"
              min={10} max={300}
            />
            <span className="text-sm text-gray-500">minutes</span>
          </div>
        </FormRow>

        <div className="mt-3 bg-[#E8F5EA] border border-[#27A737]/20 px-4 py-3 text-xs text-gray-600">
          <strong className="text-[#27A737]">Planning calculé :</strong>{' '}
          {calcPlanning(config)} — Répartis aléatoirement entre {config.schedule.start} et {config.schedule.end}.
        </div>
      </Section>

      {/* Sécurité */}
      <Section title="Sécurité" icon="🔐">
        <FormRow label="Mot de passe local (dev)" hint="Utilisé si le dépôt GitHub est inaccessible">
          <input
            type="password"
            value={config.devPassword || ''}
            onChange={e => update('devPassword', e.target.value)}
            placeholder="Laisser vide si non utilisé"
            className="input-field max-w-xs"
          />
        </FormRow>
      </Section>

      {/* Actions */}
      <div className="flex items-center gap-3">
        <button onClick={save} className="btn-primary">
          Sauvegarder
        </button>
        {saved && (
          <span className="text-sm text-[#27A737] font-medium flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2 7l3.5 3.5L12 3" stroke="#27A737" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            Sauvegardé !
          </span>
        )}
        {error && <span className="text-sm text-red-600">{error}</span>}
      </div>
    </div>
  );
}

function Section({ title, icon, children }) {
  return (
    <div className="card space-y-4">
      <div className="flex items-center gap-2 border-b border-gray-100 pb-3 mb-1">
        <span>{icon}</span>
        <span className="font-semibold text-gray-700 text-sm">{title}</span>
      </div>
      {children}
    </div>
  );
}

function FormRow({ label, hint, children }) {
  return (
    <div className="flex items-start gap-6">
      <div className="w-48 shrink-0 pt-2">
        <div className="text-sm font-medium text-gray-700">{label}</div>
        {hint && <div className="text-xs text-gray-400 mt-0.5">{hint}</div>}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

function calcPlanning(config) {
  const { dailyTarget, schedule } = config;
  const [sh, sm] = schedule.start.split(':').map(Number);
  const [eh, em] = schedule.end.split(':').map(Number);
  const totalMin = (eh * 60 + em) - (sh * 60 + sm);
  const avgInterval = (schedule.intervalMin + schedule.intervalMax) / 2;
  const possible = Math.floor(totalMin / avgInterval);
  if (dailyTarget <= possible) {
    return `${dailyTarget} avis faisables (intervalle moyen ~${Math.round(totalMin / dailyTarget)} min)`;
  }
  return `⚠ Objectif trop élevé : seulement ~${possible} avis possibles sur cette plage`;
}