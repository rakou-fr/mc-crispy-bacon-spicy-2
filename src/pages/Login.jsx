import React, { useState } from 'react';

export default function Login({ onLogin }) {
  const [githubId, setGithubId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!githubId.trim() || !password.trim()) {
      setError('Veuillez remplir tous les champs.');
      return;
    }
    setLoading(true);
    setError('');

    try {
      const ok = await window.electron?.verifyAuth(githubId.trim(), password);
      if (ok) {
        onLogin();
      } else {
        setError('Identifiants incorrects. Vérifiez votre GitHub ID et mot de passe.');
      }
    } catch (err) {
      setError('Erreur de connexion. Vérifiez votre réseau.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen w-screen bg-white flex flex-col overflow-hidden">
      {/* Titlebar */}
      <div className="titlebar h-10 bg-[#27A737] flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-2.5">
          <McDoMini />
          <span className="text-white font-bold text-sm tracking-wide">HelloMcDo Bot</span>
        </div>
        <div className="flex items-center gap-1">
          {['−', '□', '×'].map((c, i) => (
            <button key={i} onClick={() => [window.electron?.minimize, window.electron?.maximize, window.electron?.close][i]?.()}
              className="w-8 h-8 text-white/70 hover:text-white hover:bg-white/20 text-xs font-mono transition-colors">
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Login Form */}
      <div className="flex-1 flex">
        {/* Left — Brand panel */}
        <div className="w-1/2 bg-[#27A737] flex flex-col items-center justify-center gap-8 p-12">
          <div className="flex flex-col items-center gap-6">
            <div className="w-24 h-24 bg-[#FFC72C] flex items-center justify-center">
              <svg width="56" height="56" viewBox="0 0 56 56" fill="none">
                <path d="M10 42V20C10 16.13 13.13 13 17 13S24 16.13 24 20V28h8V20C32 16.13 35.13 13 39 13S46 16.13 46 20V42" stroke="#DA291C" strokeWidth="5" strokeLinecap="round"/>
              </svg>
            </div>
            <div className="text-center">
              <h1 className="text-white text-3xl font-bold tracking-tight">HelloMcDo Bot</h1>
              <p className="text-white/70 text-sm mt-2">Automatisation des avis satisfaction</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 w-full max-w-xs">
            {[
              { label: 'Questionnaires', value: '21 pages' },
              { label: 'Auto-remplissage', value: '100%' },
              { label: 'Avis positifs', value: 'Toujours' },
              { label: 'Planning', value: 'Auto' },
            ].map(s => (
              <div key={s.label} className="bg-white/10 p-3 text-center">
                <div className="text-white font-bold text-sm">{s.value}</div>
                <div className="text-white/60 text-xs">{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right — Form */}
        <div className="w-1/2 flex flex-col items-center justify-center p-12">
          <div className="w-full max-w-sm">
            <h2 className="text-gray-800 text-2xl font-bold mb-1">Connexion</h2>
            <p className="text-gray-500 text-sm mb-8">Authentification via GitHub</p>

            <form onSubmit={handleLogin} className="flex flex-col gap-4">
              <div>
                <label className="label block mb-1.5">GitHub ID</label>
                <input
                  type="text"
                  value={githubId}
                  onChange={e => setGithubId(e.target.value)}
                  placeholder="votre-username-github"
                  className="input-field"
                  autoFocus
                  disabled={loading}
                />
              </div>

              <div>
                <label className="label block mb-1.5">Mot de passe</label>
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-field"
                  disabled={loading}
                />
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2.5">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full mt-2 flex items-center justify-center gap-2 h-11"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"/>
                    Vérification...
                  </>
                ) : 'Se connecter'}
              </button>
            </form>

            <p className="text-xs text-gray-400 mt-6 text-center">
              Le mot de passe est comparé au hash SHA-256<br/>stocké dans votre dépôt GitHub.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function McDoMini() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <rect width="24" height="24" rx="4" fill="#FFC72C"/>
      <path d="M5 18V8.5C5 7.12 6.12 6 7.5 6S10 7.12 10 8.5V12h4V8.5C14 7.12 15.12 6 16.5 6S19 7.12 19 8.5V18" stroke="#DA291C" strokeWidth="2.2" strokeLinecap="round"/>
    </svg>
  );
}