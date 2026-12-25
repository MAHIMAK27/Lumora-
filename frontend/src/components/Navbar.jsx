import React from 'react';
import { Sparkles, ArrowRight } from 'lucide-react';

export default function Navbar({ onGetStarted, onExploreSkills }) {
  return (
    <header className="sticky top-0 z-30 border-b border-indigo-100/70 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-500 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <span className="text-xl font-bold tracking-tight text-slate-900">
            Lumora
          </span>
        </div>

        <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
          <a href="#features" className="transition hover:text-indigo-600">
            Features
          </a>
          <a href="#skills" className="transition hover:text-indigo-600">
            Skills
          </a>
          <a href="#how-it-works" className="transition hover:text-indigo-600">
            How it works
          </a>
        </nav>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onExploreSkills}
            className="hidden rounded-xl px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700 sm:inline-flex"
          >
            Explore Skills
          </button>
          <button
            onClick={onGetStarted}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            Get Started
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
