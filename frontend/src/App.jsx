import React, { useState } from 'react';
import LandingPage from './components/LandingPage.jsx';
import DashboardShell from './components/DashboardShell.jsx';

export default function App() {
  const [view, setView] = useState('landing');
  const [dashboardTab, setDashboardTab] = useState('dashboard');

  const openDashboard = (tab = 'dashboard') => {
    setDashboardTab(tab);
    setView('dashboard');
  };

  if (view === 'dashboard') {
    return (
      <DashboardShell
        initialTab={dashboardTab}
        onBackHome={() => setView('landing')}
      />
    );
  }

  return (
    <LandingPage
      onGetStarted={() => openDashboard('dashboard')}
      onExploreSkills={() => openDashboard('skills')}
    />
  );
}
