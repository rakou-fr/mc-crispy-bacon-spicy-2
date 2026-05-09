import React, { useState, useEffect } from 'react';
import Login from './pages/Login.jsx';
import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Parametres from './pages/Parametres.jsx';
import Lancement from './pages/Lancement.jsx';
// import Logs from './pages/Logs.jsx';
// import Historique from './pages/Historique.jsx';
// import Rapports from './pages/Rapports.jsx';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentPage, setCurrentPage] = useState('dashboard');

  const pages = {
    dashboard: <Dashboard />,
    parametres: <Parametres />,
    lancement: <Lancement />,
    // logs: <Logs />,
    // historique: <Historique />,
    // rapports: <Rapports />,
  };

  // if (!isAuthenticated) {
  //   return <Login onLogin={() => setIsAuthenticated(true)} />;
  // }

  return (
    <Layout currentPage={currentPage} onNavigate={setCurrentPage}>
      {pages[currentPage] || <Dashboard />}
    </Layout>
  );
}