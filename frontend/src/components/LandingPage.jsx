import React from 'react';
import {
  ArrowRight,
  Compass,
  Map,
  MessageSquareText,
  Trophy,
  BarChart3,
  Mic,
  Volume2,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import Navbar from './Navbar.jsx';
import { MOCK_SKILLS } from '../data/mockData.js';

const FEATURES = [
  {
    icon: Map,
    title: 'AI Learning Roadmaps',
    description:
      'Day-by-day plans tailored to your target skill, level, and available daily study time.',
  },
  {
    icon: MessageSquareText,
    title: 'Interactive AI Tutor',
    description:
      'Human-like explanations with practical examples and context-aware follow-up questions.',
  },
  {
    icon: Trophy,
    title: 'Practice Arena',
    description:
      'Targeted quizzes that grade answers, explain mistakes clearly, and track your score.',
  },
  {
    icon: BarChart3,
    title: 'Progress Analytics',
    description:
      'Monitor completed lessons, quiz accuracy, learning streaks, and roadmap completion.',
  },
];

export default function LandingPage({ onGetStarted, onExploreSkills }) {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <Navbar onGetStarted={onGetStarted} onExploreSkills={onExploreSkills} />

      {/* Hero Section */}
      <section className="bg-lumora-hero border-b border-indigo-50">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm">
              <Sparkles className="h-3.5 w-3.5" />
              Sarvam Year-End Hackathon 2026 · Resolution 04
            </div>

            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.4rem] lg:leading-[1.1]">
              Learn Smarter.{' '}
              <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-500 bg-clip-text text-transparent">
                Practice Better.
              </span>{' '}
              Grow Faster.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Lumora is your AI-powered personalized learning platform. Pick any
              skill, get a structured daily roadmap, learn with a voice-ready AI
              tutor powered by Sarvam AI, and master concepts through practice.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                onClick={onGetStarted}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-soft transition hover:from-indigo-700 hover:to-violet-700"
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                onClick={onExploreSkills}
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-6 py-3.5 text-sm font-semibold text-indigo-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50/60"
              >
                <Compass className="h-4 w-4" />
                Explore Skills
              </button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                Sarvam 105B Reasoning
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mic className="h-3.5 w-3.5 text-sky-500" />
                Saaras Voice Input
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-violet-500" />
                Bulbul Voice Output
              </span>
            </div>
          </div>

          {/* Hero Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-indigo-100 bg-white p-6 shadow-card">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    Personalized Roadmap
                  </p>
                  <h3 className="mt-1 text-lg font-bold text-slate-900">
                    Python in 14 Days
                  </h3>
                </div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  Day 4 of 14
                </span>
              </div>

              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-indigo-50">
                <div className="h-full w-[64%] rounded-full bg-gradient-to-r from-indigo-600 to-violet-500" />
              </div>
              <p className="mt-2 text-xs text-slate-500">
                64% milestone progress · 45 min/day target
              </p>

              <div className="mt-5 space-y-2.5">
                {[
                  { label: 'Variables & Data Types', done: true },
                  { label: 'Loops & Conditionals', done: true },
                  { label: 'Functions & Modular Code', done: false, active: true },
                ].map((item) => (
                  <div
                    key={item.label}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                      item.active
                        ? 'border-indigo-200 bg-indigo-50/60 font-medium text-indigo-900'
                        : 'border-slate-100 bg-slate-50/60 text-slate-600'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <CheckCircle2
                        className={`h-4 w-4 ${
                          item.done
                            ? 'text-emerald-500'
                            : item.active
                            ? 'text-indigo-600'
                            : 'text-slate-300'
                        }`}
                      />
                      {item.label}
                    </span>
                    {item.active && (
                      <span className="text-[11px] font-semibold text-indigo-600">
                        Next
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <p className="mt-4 text-center text-[11px] text-slate-400">
                Preview uses sample data
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Everything you need
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            One platform to master any skill
          </h2>
          <p className="mt-3 text-slate-600">
            Structured guidance, interactive tutoring, and immediate feedback in
            one clean workspace.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="rounded-2xl border border-indigo-100/80 bg-white p-6 shadow-soft transition hover:-translate-y-0.5 hover:border-indigo-200"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Skills Preview */}
      <section id="skills" className="border-y border-indigo-50 bg-[#f8f7ff]/70">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Skill Discovery
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                Choose what you want to learn
              </h2>
            </div>
            <button
              onClick={onExploreSkills}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Browse all skills
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {MOCK_SKILLS.map((skill) => (
              <div
                key={skill.id}
                onClick={onExploreSkills}
                className="cursor-pointer rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-soft"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                    {skill.category}
                  </span>
                  <span className="text-xs font-medium text-slate-400">
                    {skill.duration}
                  </span>
                </div>
                <h3 className="mt-3 text-lg font-bold text-slate-900">
                  {skill.name}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  {skill.description}
                </p>
                <p className="mt-4 text-xs font-medium text-indigo-600">
                  {skill.level}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-600 p-8 text-white shadow-card sm:p-12">
          <div className="grid items-center gap-8 md:grid-cols-12">
            <div className="md:col-span-8">
              <h2 className="text-2xl font-bold sm:text-3xl">
                Ready to start your next skill?
              </h2>
              <p className="mt-3 max-w-xl text-sm text-indigo-100 sm:text-base">
                Open your learner dashboard to explore skills, track daily goals,
                and prepare for your personalized AI roadmap.
              </p>
            </div>
            <div className="md:col-span-4 md:text-right">
              <button
                onClick={onGetStarted}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-50"
              >
                Open Dashboard
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-100 py-8 text-center text-xs text-slate-500">
        Lumora · Sarvam Year-End Hackathon 2026 (Resolution 04 – Learn a New Skill)
      </footer>
    </div>
  );
}
