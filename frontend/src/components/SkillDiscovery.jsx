import React, { useState } from 'react';
import { Sparkles, Loader2, AlertCircle, Clock, Calendar, Target } from 'lucide-react';
import { generateRoadmap } from '../api.js';

const SUGGESTED_SKILLS = [
  'Python',
  'Java',
  'SQL',
  'AI / ML',
  'Data Analytics',
  'Communication',
];

const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const DURATIONS = [7, 14, 30];

export default function SkillDiscovery({ onRoadmapCreated }) {
  const [skillName, setSkillName] = useState('');
  const [level, setLevel] = useState('Beginner');
  const [learningGoal, setLearningGoal] = useState('');
  const [dailyMinutes, setDailyMinutes] = useState(45);
  const [durationDays, setDurationDays] = useState(7);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [validationError, setValidationError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setValidationError('');

    const trimmedSkill = skillName.trim();
    const trimmedGoal = learningGoal.trim();
    const minutesNum = Number(dailyMinutes);

    if (trimmedSkill.length < 2) {
      setValidationError('Please enter a skill name (at least 2 characters).');
      return;
    }
    if (trimmedGoal.length < 5) {
      setValidationError('Please describe your learning goal (at least 5 characters).');
      return;
    }
    if (!Number.isFinite(minutesNum) || minutesNum < 15 || minutesNum > 240) {
      setValidationError('Daily study time must be between 15 and 240 minutes.');
      return;
    }

    setLoading(true);
    try {
      const created = await generateRoadmap({
        skill_name: trimmedSkill,
        level,
        learning_goal: trimmedGoal,
        daily_study_minutes: minutesNum,
        duration_days: durationDays,
      });
      onRoadmapCreated(created);
    } catch (err) {
      setError(
        err.message ||
          'Could not generate roadmap. Please verify the backend is running and SARVAM_API_KEY is set.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Skill Discovery
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Tell Lumora what you want to learn. Sarvam 105B will generate a
          personalized day-by-day roadmap and save it to your library.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-3xl border border-indigo-100 bg-white p-6 shadow-card sm:p-8"
      >
        {/* Skill Name */}
        <div>
          <label
            htmlFor="skill-name"
            className="block text-sm font-semibold text-slate-800"
          >
            Skill Name
          </label>
          <input
            id="skill-name"
            type="text"
            value={skillName}
            onChange={(e) => setSkillName(e.target.value)}
            placeholder="e.g., Python, SQL, Public Speaking, React..."
            className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
          <div className="mt-2.5 flex flex-wrap gap-2">
            {SUGGESTED_SKILLS.map((skill) => (
              <button
                key={skill}
                type="button"
                onClick={() => setSkillName(skill)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  skillName === skill
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-700'
                }`}
              >
                {skill}
              </button>
            ))}
          </div>
        </div>

        {/* Current Knowledge Level */}
        <div>
          <span className="block text-sm font-semibold text-slate-800">
            Current Knowledge Level
          </span>
          <div className="mt-2 grid grid-cols-3 gap-3">
            {LEVELS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setLevel(item)}
                className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                  level === item
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {/* Learning Goal */}
        <div>
          <label
            htmlFor="learning-goal"
            className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"
          >
            <Target className="h-4 w-4 text-indigo-500" />
            Learning Goal
          </label>
          <textarea
            id="learning-goal"
            rows={3}
            value={learningGoal}
            onChange={(e) => setLearningGoal(e.target.value)}
            placeholder="e.g., Build a portfolio data analysis project and prepare for technical interviews"
            className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {/* Time & Duration */}
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="daily-minutes"
              className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"
            >
              <Clock className="h-4 w-4 text-indigo-500" />
              Available Study Time / Day (min)
            </label>
            <input
              id="daily-minutes"
              type="number"
              min={15}
              max={240}
              step={5}
              value={dailyMinutes}
              onChange={(e) => setDailyMinutes(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <Calendar className="h-4 w-4 text-indigo-500" />
              Preferred Duration
            </span>
            <div className="mt-2 grid grid-cols-3 gap-2.5">
              {DURATIONS.map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setDurationDays(days)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                    durationDays === days
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
                  }`}
                >
                  {days} days
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Validation / API Errors */}
        {(validationError || error) && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{validationError || error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-soft transition hover:from-indigo-700 hover:to-violet-700 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating roadmap with Sarvam 105B...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Generate AI Learning Roadmap
            </>
          )}
        </button>
      </form>
    </div>
  );
}
