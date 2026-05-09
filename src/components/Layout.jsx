import React from 'react';

const NAV = [
  { key: 'dashboard',  label: 'Tableau de bord', icon: IconGrid },
  { key: 'lancement',  label: 'Lancement',        icon: IconPlay },
  { key: 'parametres', label: 'Paramètres',       icon: IconSettings },
  { key: 'logs',       label: 'Journaux',         icon: IconTerminal },
  { key: 'historique', label: 'Historique',       icon: IconClock },
  { key: 'rapports',   label: 'Rapports',         icon: IconChart },
];

export default function Layout({ children, currentPage, onNavigate }) {
  const api = window.electron;

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden">
      {/* Titlebar */}
      <div className="titlebar h-10 bg-[#27A737] flex items-center justify-between px-4 shrink-0 z-50">
        <div className="flex items-center gap-2.5">
          <McDoLogo size={22} />
          <span className="text-white font-bold text-sm tracking-wide">HelloMcDo Bot</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => api?.minimize()}
            className="w-8 h-8 flex items-center justify-center text-white/70 hover:text-white hover:bg-white/20 transition-colors"
            title="Réduire"
          >
            <svg width="10" height="1" viewBox="0 0 10 1" fill="currentColor"><rect width="10" height="1"/></svg>
          </button>
          <button
            onClick={() => api?.maximize()}
            className="w-8 h-8 flex items-center justify-center text-white/70 hover:text-white hover:bg-white/20 transition-colors"
            title="Agrandir"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2"><rect x="0.6" y="0.6" width="8.8" height="8.8"/></svg>
          </button>
          <button
            onClick={() => api?.close()}
            className="w-8 h-8 flex items-center justify-center text-white/70 hover:text-white hover:bg-red-500 transition-colors"
            title="Fermer"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5"><line x1="0" y1="0" x2="10" y2="10"/><line x1="10" y1="0" x2="0" y2="10"/></svg>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-52 bg-white border-r border-gray-200 flex flex-col shrink-0">
          <div className="flex-1 py-3">
            {NAV.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => onNavigate(key)}
                className={`nav-item w-full text-left ${currentPage === key ? 'active' : ''}`}
              >
                <Icon size={16} />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <div className="p-4 border-t border-gray-200">
            <div className="text-xs text-gray-400 text-center">v1.0.0 — HelloMcDo Bot</div>
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 overflow-y-auto bg-[#F9F9F9]">
          {children}
        </main>
      </div>
    </div>
  );
}

// ─── Icons (inline SVG) ──────────────────────────────────────────────────────

function McDoLogo({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect width="24" height="24" rx="4" fill="#FFC72C"/>
      <path d="M5 18V8.5C5 7.12 6.12 6 7.5 6S10 7.12 10 8.5V12h4V8.5C14 7.12 15.12 6 16.5 6S19 7.12 19 8.5V18" stroke="#DA291C" strokeWidth="2.2" strokeLinecap="round"/>
    </svg>
  );
}

function IconGrid({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <rect x="1" y="1" width="5.5" height="5.5" rx="1"/><rect x="9.5" y="1" width="5.5" height="5.5" rx="1"/>
      <rect x="1" y="9.5" width="5.5" height="5.5" rx="1"/><rect x="9.5" y="9.5" width="5.5" height="5.5" rx="1"/>
    </svg>
  );
}

function IconPlay({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="3,2 13,8 3,14" fill="none"/>
    </svg>
  );
}

function IconSettings({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <circle cx="8" cy="8" r="2.5"/>
      <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3.05 3.05l1.41 1.41M11.54 11.54l1.41 1.41M3.05 12.95l1.41-1.41M11.54 4.46l1.41-1.41"/>
    </svg>
  );
}

function IconTerminal({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1" y="2" width="14" height="12" rx="1.5"/>
      <path d="M4 6l2.5 2L4 10"/><path d="M9 10h3"/>
    </svg>
  );
}

function IconClock({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <circle cx="8" cy="8" r="6.5"/><path d="M8 4.5V8l2.5 1.5"/>
    </svg>
  );
}

function IconChart({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 14h14"/><rect x="2" y="8" width="3" height="6"/><rect x="6.5" y="5" width="3" height="9"/><rect x="11" y="2" width="3" height="12"/>
    </svg>
  );
}