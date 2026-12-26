import React, { useState } from 'react';
import {
  LayoutDashboard,
  Compass,
  Map,
  MessageSquareText,
  Trophy,
  BarChart3,
  Sparkles,
  Flame,
  BookOpen,
  Target,
  Menu,
  X,
  ArrowLeft,
  CheckCircle2,
  Circle,
  Clock,
} from 'lucide-react';
import {
  MOCK_USER,
  MOCK_LEARNING_PATHS,
  MOCK_DAILY_GOALS,
} from '../data/mockData.js';
import SkillDiscovery from './SkillDiscovery.jsx';
import RoadmapView from './RoadmapView.jsx';
import AITutor from './AITutor.jsx';
import PracticeArena from './PracticeArena.jsx';
import ProgressDashboard from './ProgressDashboard.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'skills', label: 'Skill Discovery', icon: Compass },
  { id: 'roadmap', label: 'AI Roadmap', icon: Map },
  { id: 'tutor', label: 'AI Tutor', icon: MessageSquareText },
  { id: 'practice', label: 'Practice Arena', icon: Trophy },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
];

export default function DashboardShell({ initialTab = 'dashboard', onBackHome }) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeRoadmap, setActiveRoadmap] = useState(null);

  const handleSelectTab = (id) => {
    setActiveTab(id);
    setSidebarOpen(false);
  };

  const handleRoadmapCreated = (roadmap) => {
    setActiveRoadmap(roadmap);
    setActiveTab('roadmap');
  };

  return (
    <div className="flex min-h-screen bg-[#f8f8fc] text-slate-900">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-indigo-100 bg-white transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-indigo-50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-500 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              Lumora
            </span>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-indigo-600' : 'text-slate-400'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-indigo-50 p-3">
          <button
            onClick={onBackHome}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Landing
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-indigo-100/80 bg-white/85 px-4 py-3.5 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-base font-bold text-slate-900 sm:text-lg">
                {NAV_ITEMS.find((i) => i.id === activeTab)?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 sm:inline-flex sm:items-center sm:gap-1.5">
              <Flame className="h-3.5 w-3.5" />
              {MOCK_USER.streak} day streak
            </span>
            <span className="rounded-full border border-indigo-100 bg-indigo-50/70 px-3 py-1 text-[11px] font-medium text-indigo-700">
              Mock data
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
          {activeTab === 'dashboard' && <DashboardOverview onNavigate={handleSelectTab} />}
          {activeTab === 'skills' && (
            <SkillDiscovery onRoadmapCreated={handleRoadmapCreated} />
          )}
          {activeTab === 'roadmap' && (
            <RoadmapView
              activeRoadmap={activeRoadmap}
              onSelectRoadmap={setActiveRoadmap}
              onNewSkill={() => handleSelectTab('skills')}
            />
          )}
          {activeTab === 'tutor' && <AITutor />}
          {activeTab === 'practice' && <PracticeArena />}
          {activeTab === 'progress' && (
            <ProgressDashboard onNavigate={handleSelectTab} />
          )}
          {activeTab !== 'dashboard' &&
            activeTab !== 'skills' &&
            activeTab !== 'roadmap' &&
            activeTab !== 'tutor' &&
            activeTab !== 'practice' &&
            activeTab !== 'progress' && (
              <ModulePlaceholder
                title={NAV_ITEMS.find((i) => i.id === activeTab)?.label}
              />
            )}
        </main>
      </div>
    </div>
  );
}

function DashboardOverview({ onNavigate }) {
  const goalPct = Math.round(
    (MOCK_USER.completedMinutesToday / MOCK_USER.dailyGoalMinutes) * 100
  );

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-500 p-6 text-white shadow-card sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-100">
          Welcome back
        </p>
        <h2 className="mt-1.5 text-2xl font-bold sm:text-3xl">
          Hello, {MOCK_USER.name}
        </h2>
        <p className="mt-2 max-w-xl text-sm text-indigo-100">
          You have completed {MOCK_USER.completedMinutesToday} of{' '}
          {MOCK_USER.dailyGoalMinutes} minutes today. Keep your{' '}
          {MOCK_USER.streak}-day learning streak going.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            onClick={() => onNavigate('skills')}
            className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
          >
            Explore Skills
          </button>
          <button
            onClick={() => onNavigate('roadmap')}
            className="rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
          >
            Open AI Roadmap
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Learning Streak',
            value: `${MOCK_USER.streak} days`,
            icon: Flame,
            tint: 'text-amber-600 bg-amber-50',
          },
          {
            label: 'Completed Lessons',
            value: MOCK_USER.completedLessons,
            icon: BookOpen,
            tint: 'text-indigo-600 bg-indigo-50',
          },
          {
            label: 'Avg Quiz Score',
            value: `${MOCK_USER.avgQuizScore}%`,
            icon: Trophy,
            tint: 'text-emerald-600 bg-emerald-50',
          },
          {
            label: 'Daily Goal',
            value: `${goalPct}%`,
            icon: Target,
            tint: 'text-sky-600 bg-sky-50',
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="rounded-2xl border border-indigo-100/80 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {stat.label}
                </span>
                <div className={`rounded-lg p-2 ${stat.tint}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">
                {stat.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Learning Paths & Daily Goals */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <h3 className="text-base font-bold text-slate-900">
            Current Learning Paths
          </h3>
          {MOCK_LEARNING_PATHS.map((path) => (
            <div
              key={path.id}
              className="rounded-2xl border border-indigo-100/80 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                    {path.level}
                  </span>
                  <h4 className="mt-2 text-lg font-bold text-slate-900">
                    {path.title}
                  </h4>
                  <p className="mt-1 text-xs text-slate-500">
                    Next up: {path.nextTopic}
                  </p>
                </div>
                <span className="text-sm font-bold text-indigo-600">
                  {path.progress}%
                </span>
              </div>
              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-indigo-50">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${path.accent}`}
                  style={{ width: `${path.progress}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-400">
                {path.daysRemaining} days remaining on roadmap
              </p>
            </div>
          ))}
        </div>

        <div className="lg:col-span-5">
          <h3 className="mb-4 text-base font-bold text-slate-900">
            Daily Goals
          </h3>
          <div className="rounded-2xl border border-indigo-100/80 bg-white p-5 shadow-sm">
            <div className="space-y-3">
              {MOCK_DAILY_GOALS.map((goal) => (
                <div
                  key={goal.id}
                  className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5"
                >
                  {goal.done ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        goal.done ? 'text-slate-400 line-through' : 'text-slate-800'
                      }`}
                    >
                      {goal.title}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
                      <Clock className="h-3 w-3" />
                      {goal.duration}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ModulePlaceholder({ title }) {
  return (
    <div className="rounded-3xl border border-dashed border-indigo-200 bg-white p-12 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
        <Sparkles className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-xl font-bold text-slate-900">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
        This module shell is ready. Backend SQLite persistence and Sarvam AI
        integrations (105B, Saaras, Bulbul) will be connected in the upcoming
        build stages.
      </p>
    </div>
  );
}
