import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Flame,
  Clock,
  Trophy,
  BookOpen,
  CheckCircle2,
  Target,
  Lightbulb,
  Loader2,
  AlertCircle,
  Plus,
  TrendingUp,
} from 'lucide-react';
import { fetchProgressOverview, logStudySession } from '../api.js';

function formatMinutes(total) {
  if (!total || total <= 0) return '0 min';
  const hrs = Math.floor(total / 60);
  const mins = total % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function DailyActivityChart({ data }) {
  const maxMinutes = Math.max(...data.map((d) => d.minutes), 0);
  const maxSessions = Math.max(...data.map((d) => d.sessions), 0);
  const hasAny = maxMinutes > 0 || maxSessions > 0;

  if (!hasAny) {
    return (
      <p className="py-10 text-center text-xs text-slate-400">
        No recorded learning sessions in the last 14 days yet. Complete a roadmap
        day, take a quiz, or log a study session to populate this chart.
      </p>
    );
  }

  return (
    <div className="mt-4 flex h-44 items-end gap-1.5 sm:gap-2">
      {data.map((item) => {
        const value = maxMinutes > 0 ? item.minutes : item.sessions;
        const maxVal = maxMinutes > 0 ? maxMinutes : maxSessions;
        const heightPct = value > 0 ? Math.max(10, Math.round((value / maxVal) * 100)) : 4;
        const dayLabel = item.date.slice(8, 10);
        return (
          <div key={item.date} className="group flex flex-1 flex-col items-center gap-1.5">
            <div className="relative flex h-36 w-full items-end">
              <div
                title={`${item.date}: ${item.minutes} min · ${item.sessions} session(s)`}
                className={`w-full rounded-t-lg transition-all ${
                  value > 0
                    ? 'bg-gradient-to-t from-indigo-600 to-violet-400 hover:from-indigo-700 hover:to-violet-500'
                    : 'bg-slate-100'
                }`}
                style={{ height: `${heightPct}%` }}
              />
            </div>
            <span className="text-[10px] font-medium text-slate-400">{dayLabel}</span>
          </div>
        );
      })}
    </div>
  );
}

function WeeklyStudyChart({ data }) {
  const maxMins = Math.max(...data.map((w) => w.minutes), 0);
  if (maxMins === 0) {
    return (
      <p className="py-10 text-center text-xs text-slate-400">
        No weekly study time logged yet.
      </p>
    );
  }

  return (
    <div className="mt-4 flex h-44 items-end gap-3">
      {data.map((week) => {
        const heightPct = week.minutes > 0 ? Math.max(10, Math.round((week.minutes / maxMins) * 100)) : 4;
        return (
          <div key={week.week_start} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="text-[10px] font-semibold text-indigo-700">
              {week.minutes > 0 ? `${week.minutes}m` : ''}
            </span>
            <div className="flex h-28 w-full items-end">
              <div
                title={`Week of ${week.label}: ${week.minutes} min (${week.sessions} sessions)`}
                className={`w-full rounded-t-xl transition-all ${
                  week.minutes > 0
                    ? 'bg-gradient-to-t from-sky-500 to-indigo-500'
                    : 'bg-slate-100'
                }`}
                style={{ height: `${heightPct}%` }}
              />
            </div>
            <span className="text-[10px] font-medium text-slate-400">{week.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function QuizTrendChart({ history }) {
  if (!history || history.length === 0) {
    return (
      <p className="py-10 text-center text-xs text-slate-400">
        Complete your first quiz in Practice Arena to see score trends over time.
      </p>
    );
  }

  const width = 460;
  const height = 160;
  const padX = 28;
  const padY = 20;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const points = history.map((q, idx) => {
    const x =
      history.length === 1
        ? width / 2
        : padX + (idx / (history.length - 1)) * plotW;
    const y = padY + plotH - (q.score_percent / 100) * plotH;
    return { x, y, q };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full">
        {[0, 50, 100].map((val) => {
          const y = padY + plotH - (val / 100) * plotH;
          return (
            <g key={val}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray="4 4"
              />
              <text x={2} y={y + 4} fontSize="10" fill="#94a3b8">
                {val}%
              </text>
            </g>
          );
        })}
        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="#6366f1"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={polyline}
          />
        )}
        {points.map((p) => (
          <g key={p.q.id}>
            <circle cx={p.x} cy={p.y} r="5" fill="#4f46e5" stroke="#fff" strokeWidth="2">
              <title>{`${p.q.title}: ${p.q.score_percent}%`}</title>
            </circle>
            <text
              x={p.x}
              y={Math.max(12, p.y - 10)}
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="#4338ca"
            >
              {p.q.score_percent}%
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function ProgressDashboard({ onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Manual study session logger
  const [sessionSkill, setSessionSkill] = useState('');
  const [sessionMinutes, setSessionMinutes] = useState(30);
  const [logging, setLogging] = useState(false);

  const loadProgress = async () => {
    setLoading(true);
    setError('');
    try {
      const overview = await fetchProgressOverview();
      setData(overview);
      if (!sessionSkill && overview.roadmap_completion?.length > 0) {
        setSessionSkill(overview.roadmap_completion[0].skill_name);
      }
    } catch (err) {
      setError(
        err.message ||
          'Could not load learning progress. Please ensure the FastAPI backend is running.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProgress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogSession = async (e) => {
    e.preventDefault();
    if (logging) return;
    const trimmed = sessionSkill.trim();
    const mins = Number(sessionMinutes);
    if (trimmed.length < 2) {
      setError('Please enter a skill name to log a study session.');
      return;
    }
    if (!Number.isFinite(mins) || mins < 1 || mins > 480) {
      setError('Study duration must be between 1 and 480 minutes.');
      return;
    }

    setLogging(true);
    setError('');
    try {
      await logStudySession({ skill_name: trimmed, duration_minutes: mins });
      await loadProgress();
    } catch (err) {
      setError(err.message || 'Could not log study session.');
    } finally {
      setLogging(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-indigo-100 bg-white py-20 text-slate-600 shadow-sm">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        <p className="mt-3 text-sm font-medium">Loading your real learning progress...</p>
      </div>
    );
  }

  const overall = data?.overall || {
    total_progress_percent: 0,
    completed_days: 0,
    total_roadmap_days: 0,
    current_streak: 0,
    longest_streak: 0,
    total_study_minutes: 0,
    quizzes_attempted: 0,
    average_quiz_score: null,
    skills_learning: 0,
    skills_completed: 0,
  };

  const statCards = [
    {
      label: 'Total Progress',
      value: `${overall.total_progress_percent}%`,
      sub: `${overall.completed_days}/${overall.total_roadmap_days} roadmap days`,
      icon: BarChart3,
      tint: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Completed Days',
      value: overall.completed_days,
      sub: `of ${overall.total_roadmap_days} planned`,
      icon: CheckCircle2,
      tint: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Learning Streak',
      value: `${overall.current_streak}d`,
      sub: `Longest: ${overall.longest_streak}d`,
      icon: Flame,
      tint: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Total Study Time',
      value: formatMinutes(overall.total_study_minutes),
      sub: 'Logged sessions',
      icon: Clock,
      tint: 'bg-sky-50 text-sky-600',
    },
    {
      label: 'Quizzes Attempted',
      value: overall.quizzes_attempted,
      sub: overall.quizzes_attempted === 0 ? 'None yet' : 'Completed attempts',
      icon: Trophy,
      tint: 'bg-violet-50 text-violet-600',
    },
    {
      label: 'Average Quiz Score',
      value:
        overall.average_quiz_score !== null
          ? `${overall.average_quiz_score}%`
          : '—',
      sub:
        overall.quizzes_attempted < 2
          ? 'Need more attempts'
          : 'Across completed quizzes',
      icon: TrendingUp,
      tint: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Skills Learning',
      value: overall.skills_learning,
      sub: 'Active roadmaps',
      icon: BookOpen,
      tint: 'bg-sky-50 text-sky-600',
    },
    {
      label: 'Skills Completed',
      value: overall.skills_completed,
      sub: '100% roadmap days done',
      icon: Target,
      tint: 'bg-emerald-50 text-emerald-600',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Log Session */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Learning Progress Analytics
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Live statistics calculated directly from your SQLite roadmaps, tutor
            activity, quizzes, and logged study sessions.
          </p>
        </div>

        <form
          onSubmit={handleLogSession}
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-indigo-100 bg-white p-2 shadow-xs"
        >
          <input
            type="text"
            value={sessionSkill}
            onChange={(e) => setSessionSkill(e.target.value)}
            placeholder="Skill (e.g. Python)"
            className="w-32 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-400"
          />
          <input
            type="number"
            min={1}
            max={480}
            value={sessionMinutes}
            onChange={(e) => setSessionMinutes(e.target.value)}
            className="w-20 rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-400"
          />
          <span className="text-[11px] text-slate-400">min</span>
          <button
            type="submit"
            disabled={logging}
            className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {logging ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
            Log Study
          </button>
        </form>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-indigo-100/80 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {card.label}
                </span>
                <div className={`rounded-lg p-2 ${card.tint}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2.5 text-2xl font-bold text-slate-900">
                {card.value}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-indigo-100 bg-white p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">
            Daily Learning Activity (Last 14 Days)
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Minutes studied per day from logged sessions
          </p>
          <DailyActivityChart data={data?.daily_activity || []} />
        </div>

        <div className="rounded-3xl border border-indigo-100 bg-white p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">
            Weekly Study Time (Last 6 Weeks)
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Total minutes across completed days, quizzes, tutor, and manual logs
          </p>
          <WeeklyStudyChart data={data?.weekly_study_time || []} />
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-indigo-100 bg-white p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">
            Quiz Performance Over Time
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Percentage score across your completed Practice Arena attempts
          </p>
          <QuizTrendChart history={data?.quiz_history || []} />
        </div>

        <div className="rounded-3xl border border-indigo-100 bg-white p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">
            Topic-wise Performance
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Aggregated accuracy from completed quiz questions
          </p>
          {data?.topic_performance?.length > 0 ? (
            <div className="mt-4 space-y-3">
              {data.topic_performance.map((tp) => {
                const barColor =
                  tp.accuracy_percent >= 80
                    ? 'bg-emerald-500'
                    : tp.accuracy_percent >= 50
                    ? 'bg-indigo-500'
                    : 'bg-rose-500';
                return (
                  <div key={tp.topic}>
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-700">{tp.topic}</span>
                      <span className="text-slate-500">
                        {tp.correct}/{tp.total} ({tp.accuracy_percent}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${tp.accuracy_percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-10 text-center text-xs text-slate-400">
              No topic-wise quiz data yet. Take a quiz in Practice Arena to see
              your strengths and weak spots.
            </p>
          )}
        </div>
      </div>

      {/* Roadmap Completion & Recommendations */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-indigo-100 bg-white p-6 shadow-sm lg:col-span-6">
          <h3 className="text-sm font-bold text-slate-900">Roadmap Completion</h3>
          {data?.roadmap_completion?.length > 0 ? (
            <div className="mt-4 space-y-4">
              {data.roadmap_completion.map((rm) => (
                <div
                  key={rm.id}
                  className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-indigo-700">
                        {rm.skill_name} · {rm.level}
                      </span>
                      <h4 className="text-sm font-bold text-slate-900">{rm.title}</h4>
                    </div>
                    <span className="text-sm font-bold text-indigo-600">
                      {rm.percent}%
                    </span>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-indigo-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-500"
                      style={{ width: `${rm.percent}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {rm.completed_days}/{rm.total_days} days completed
                    </span>
                    {rm.next_day ? (
                      <span>Next: Day {rm.next_day.day}</span>
                    ) : (
                      <span className="font-semibold text-emerald-600">Completed</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center">
              <p className="text-xs text-slate-400">
                No roadmaps created yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate?.('skills')}
                className="mt-3 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Create Roadmap
              </button>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-indigo-100 bg-white p-6 shadow-sm lg:col-span-6">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Lightbulb className="h-4 w-4 text-amber-500" />
            Personalized Recommendations
          </h3>
          <div className="mt-4 space-y-3">
            {(data?.recommendations || []).map((rec, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-indigo-100/70 bg-indigo-50/40 p-4"
              >
                <p className="text-sm font-semibold text-slate-900">{rec.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {rec.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
