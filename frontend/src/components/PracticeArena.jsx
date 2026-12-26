import React, { useEffect, useState } from 'react';
import {
  Trophy,
  Sparkles,
  Loader2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Lightbulb,
  Target,
  Trash2,
  RotateCcw,
  History,
  Play,
} from 'lucide-react';
import {
  deleteQuiz,
  fetchQuiz,
  fetchQuizzes,
  fetchRoadmaps,
  generateQuiz,
  submitQuiz,
} from '../api.js';

const SUGGESTED_SKILLS = [
  'Python',
  'Java',
  'SQL',
  'AI / ML',
  'Data Analytics',
  'Communication',
];
const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced'];
const COUNTS = [5, 10, 15];

export default function PracticeArena() {
  const [roadmaps, setRoadmaps] = useState([]);
  const [history, setHistory] = useState([]);
  const [loadingInit, setLoadingInit] = useState(true);

  // Setup state
  const [selectedRoadmapId, setSelectedRoadmapId] = useState('');
  const [selectedDay, setSelectedDay] = useState('');
  const [skillName, setSkillName] = useState('Python');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('Beginner');
  const [questionCount, setQuestionCount] = useState(5);

  // Active / Results state
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});

  // Request states
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');

  const selectedRoadmap = roadmaps.find((r) => String(r.id) === String(selectedRoadmapId));
  const selectedDayObj = selectedRoadmap?.days?.find(
    (d) => String(d.day) === String(selectedDay)
  );

  useEffect(() => {
    let mounted = true;
    const loadData = async () => {
      setLoadingInit(true);
      setError('');
      try {
        const [rmList, quizList] = await Promise.all([fetchRoadmaps(), fetchQuizzes()]);
        if (!mounted) return;
        setRoadmaps(rmList);
        setHistory(quizList);
        if (rmList.length > 0) {
          setSelectedRoadmapId(String(rmList[0].id));
          setSkillName(rmList[0].skill_name);
          setDifficulty(rmList[0].level);
        }
      } catch (err) {
        if (!mounted) return;
        setError(
          err.message ||
            'Could not load Practice Arena data. Please ensure the FastAPI backend is running.'
        );
      } finally {
        if (mounted) setLoadingInit(false);
      }
    };
    loadData();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSelectRoadmap = (roadmapId) => {
    setSelectedRoadmapId(roadmapId);
    setSelectedDay('');
    setTopic('');
    const rm = roadmaps.find((r) => String(r.id) === String(roadmapId));
    if (rm) {
      setSkillName(rm.skill_name);
      setDifficulty(rm.level);
    }
  };

  const handleStartQuiz = async (e) => {
    e.preventDefault();
    if (generating) return;
    setError('');

    const trimmedSkill = skillName.trim();
    if (trimmedSkill.length < 2) {
      setError('Please enter or select a skill name.');
      return;
    }

    setGenerating(true);
    try {
      const payload = {
        skill_name: trimmedSkill,
        difficulty,
        question_count: questionCount,
      };
      if (selectedRoadmapId) {
        payload.roadmap_id = Number(selectedRoadmapId);
      }
      if (selectedDayObj) {
        payload.day_number = selectedDayObj.day;
        payload.topic = selectedDayObj.topic;
      } else if (topic.trim()) {
        payload.topic = topic.trim();
      }

      const created = await generateQuiz(payload);
      setActiveQuiz(created);
      setAnswers({});
      setCurrentIndex(0);
      setHistory((prev) => [created, ...prev.filter((q) => q.id !== created.id)]);
    } catch (err) {
      setError(
        err.message ||
          'Failed to generate quiz with Sarvam 105B. Please try again.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenQuiz = async (quiz) => {
    setError('');
    try {
      const full = await fetchQuiz(quiz.id);
      setActiveQuiz(full);
      setCurrentIndex(0);
      setAnswers(full.user_answers || {});
    } catch (err) {
      setError(err.message || 'Could not open quiz.');
    }
  };

  const handleDeleteQuiz = async (id) => {
    if (deletingId) return;
    setDeletingId(id);
    setError('');
    try {
      await deleteQuiz(id);
      setHistory((prev) => prev.filter((q) => q.id !== id));
      if (activeQuiz?.id === id) {
        setActiveQuiz(null);
      }
    } catch (err) {
      setError(err.message || 'Could not delete quiz.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSelectOption = (questionId, optionIndex) => {
    if (!activeQuiz || activeQuiz.status === 'completed' || submitting) return;
    setAnswers((prev) => ({
      ...prev,
      [String(questionId)]: optionIndex,
    }));
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz || submitting || activeQuiz.status === 'completed') return;
    setError('');
    setSubmitting(true);
    try {
      const graded = await submitQuiz(activeQuiz.id, answers);
      setActiveQuiz(graded);
      setHistory((prev) => prev.map((q) => (q.id === graded.id ? graded : q)));
    } catch (err) {
      setError(err.message || 'Failed to submit quiz answers.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBackToSetup = () => {
    setActiveQuiz(null);
    setAnswers({});
    setCurrentIndex(0);
    setError('');
  };

  // ---------- RESULTS VIEW ----------
  if (activeQuiz && activeQuiz.status === 'completed') {
    const score = activeQuiz.score_percent ?? 0;
    const scoreColor =
      score >= 80
        ? 'from-emerald-500 to-teal-500'
        : score >= 50
        ? 'from-indigo-600 to-violet-600'
        : 'from-amber-500 to-rose-500';

    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleBackToSetup}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
            Back to Practice Arena
          </button>
          <button
            type="button"
            onClick={handleBackToSetup}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <RotateCcw className="h-4 w-4" />
            New Quiz
          </button>
        </div>

        {/* Score Summary */}
        <div className={`rounded-3xl bg-gradient-to-br ${scoreColor} p-6 text-white shadow-card sm:p-8`}>
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white/80">
                Quiz Completed · {activeQuiz.skill_name} · {activeQuiz.difficulty}
              </p>
              <h2 className="mt-1.5 text-2xl font-bold sm:text-3xl">
                {activeQuiz.title}
              </h2>
              <p className="mt-2 text-sm text-white/90">
                Topic: {activeQuiz.topic || activeQuiz.skill_name}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 px-6 py-4 text-center backdrop-blur-xs">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/80">
                Score
              </p>
              <p className="mt-1 text-4xl font-extrabold">{score}%</p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-white/15 p-3">
              <p className="text-xl font-bold">{activeQuiz.question_count}</p>
              <p className="text-xs text-white/80">Total Questions</p>
            </div>
            <div className="rounded-2xl bg-white/15 p-3">
              <p className="text-xl font-bold">{activeQuiz.correct_count}</p>
              <p className="text-xs text-white/80">Correct</p>
            </div>
            <div className="rounded-2xl bg-white/15 p-3">
              <p className="text-xl font-bold">{activeQuiz.incorrect_count}</p>
              <p className="text-xs text-white/80">Incorrect</p>
            </div>
          </div>
        </div>

        {/* Topic-wise Performance */}
        {activeQuiz.topic_performance?.length > 0 && (
          <div className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">
              Topic-wise Performance
            </h3>
            <div className="mt-4 space-y-3">
              {activeQuiz.topic_performance.map((tp) => {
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
          </div>
        )}

        {/* Weak Topics & Recommendations */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Target className="h-4 w-4 text-rose-500" />
              Weak Topics to Focus On
            </h3>
            {activeQuiz.weak_topics?.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {activeQuiz.weak_topics.map((wt) => (
                  <span
                    key={wt}
                    className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700"
                  >
                    {wt}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-emerald-700">
                Great job! No weak topics detected in this attempt.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Lightbulb className="h-4 w-4 text-amber-500" />
              Revision Recommendations
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              {(activeQuiz.recommendations || []).map((rec, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Question-by-Question Review */}
        <div className="space-y-4">
          <h3 className="text-base font-bold text-slate-900">Answer Review</h3>
          {activeQuiz.questions.map((q, idx) => {
            const userChoice = activeQuiz.user_answers?.[String(q.id)];
            const isCorrect = userChoice === q.correct_index;
            return (
              <div
                key={q.id}
                className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-xs font-bold text-indigo-700">
                      {idx + 1}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {q.question}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                        {q.subtopic} · {q.difficulty}
                      </p>
                    </div>
                  </div>
                  {isCorrect ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                  ) : (
                    <XCircle className="h-5 w-5 shrink-0 text-rose-500" />
                  )}
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt, oIdx) => {
                    const isRightOpt = oIdx === q.correct_index;
                    const isUserOpt = oIdx === userChoice;
                    let cls = 'border-slate-100 bg-slate-50/60 text-slate-600';
                    if (isRightOpt) {
                      cls = 'border-emerald-300 bg-emerald-50 font-medium text-emerald-900';
                    } else if (isUserOpt && !isRightOpt) {
                      cls = 'border-rose-300 bg-rose-50 font-medium text-rose-900';
                    }
                    return (
                      <div
                        key={oIdx}
                        className={`rounded-xl border px-3.5 py-2.5 text-xs ${cls}`}
                      >
                        {opt}
                        {isRightOpt && (
                          <span className="ml-2 text-[10px] font-bold uppercase text-emerald-700">
                            Correct
                          </span>
                        )}
                        {isUserOpt && !isRightOpt && (
                          <span className="ml-2 text-[10px] font-bold uppercase text-rose-700">
                            Your answer
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 rounded-xl bg-indigo-50/60 px-3.5 py-2.5 text-xs text-slate-700">
                  <span className="font-semibold text-indigo-800">Explanation: </span>
                  {q.explanation}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------- ACTIVE QUIZ VIEW ----------
  if (activeQuiz && activeQuiz.status === 'in_progress') {
    const questions = activeQuiz.questions || [];
    const currentQ = questions[currentIndex];
    const answeredCount = Object.keys(answers).length;
    const progressPct = questions.length
      ? Math.round(((currentIndex + 1) / questions.length) * 100)
      : 0;
    const selectedOpt = currentQ ? answers[String(currentQ.id)] : undefined;

    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              {activeQuiz.skill_name} · {activeQuiz.difficulty}
            </p>
            <h2 className="text-xl font-bold text-slate-900">{activeQuiz.title}</h2>
          </div>
          <button
            type="button"
            onClick={handleBackToSetup}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Exit to Arena
          </button>
        </div>

        {/* Progress Bar */}
        <div className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>
              Question {currentIndex + 1} of {questions.length}
            </span>
            <span>
              {answeredCount} of {questions.length} answered
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-indigo-50">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-500 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {questions.map((q, idx) => {
              const isAnswered = answers[String(q.id)] !== undefined;
              const isCurrent = idx === currentIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-7 w-7 rounded-lg text-xs font-semibold transition ${
                    isCurrent
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : isAnswered
                      ? 'bg-indigo-100 text-indigo-800'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Question Card */}
        {currentQ && (
          <div className="rounded-3xl border border-indigo-100 bg-white p-6 shadow-card sm:p-8">
            <span className="inline-block rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
              {currentQ.subtopic || activeQuiz.topic}
            </span>
            <h3 className="mt-3 text-lg font-bold text-slate-900">
              {currentQ.question}
            </h3>

            <div className="mt-5 space-y-3">
              {currentQ.options.map((opt, idx) => {
                const chosen = selectedOpt === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectOption(currentQ.id, idx)}
                    className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left text-sm transition ${
                      chosen
                        ? 'border-indigo-600 bg-indigo-50 font-semibold text-indigo-900 shadow-xs'
                        : 'border-slate-200 bg-slate-50/40 text-slate-700 hover:border-indigo-300 hover:bg-white'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                        chosen
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white text-slate-500 ring-1 ring-slate-200'
                      }`}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            {/* Navigation */}
            <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-indigo-50 pt-5">
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                disabled={currentIndex === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>

              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmitQuiz}
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-2.5 text-sm font-semibold text-white shadow-soft transition hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <Trophy className="h-4 w-4" />
                      Submit Quiz ({answeredCount}/{questions.length})
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---------- SETUP & HISTORY VIEW ----------
  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Quiz Builder Form */}
      <div className="space-y-5 lg:col-span-7">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Practice Arena
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Generate targeted multiple-choice quizzes with Sarvam 105B based on
            your skill, roadmap topic, and difficulty level.
          </p>
        </div>

        <form
          onSubmit={handleStartQuiz}
          className="space-y-5 rounded-3xl border border-indigo-100 bg-white p-6 shadow-card"
        >
          {/* Roadmap & Topic */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
                Roadmap (Optional)
              </label>
              <select
                value={selectedRoadmapId}
                onChange={(e) => handleSelectRoadmap(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">Custom skill (no roadmap)</option>
                {roadmaps.map((rm) => (
                  <option key={rm.id} value={rm.id}>
                    {rm.skill_name} ({rm.level}, {rm.duration_days}d)
                  </option>
                ))}
              </select>
            </div>

            {selectedRoadmap ? (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Roadmap Topic / Day
                </label>
                <select
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
                >
                  <option value="">Entire roadmap</option>
                  {selectedRoadmap.days.map((d) => (
                    <option key={d.day} value={d.day}>
                      Day {d.day}: {d.topic}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Specific Topic (Optional)
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Loops, SQL Joins..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            )}
          </div>

          {/* Skill */}
          <div>
            <label className="block text-sm font-semibold text-slate-800">
              Skill
            </label>
            <input
              type="text"
              value={skillName}
              onChange={(e) => setSkillName(e.target.value)}
              placeholder="e.g., Python, SQL, Communication..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SUGGESTED_SKILLS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSkillName(s)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    skillName === s
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty & Count */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="block text-sm font-semibold text-slate-800">
                Difficulty
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {DIFFICULTIES.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDifficulty(lvl)}
                    className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                      difficulty === lvl
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-sm font-semibold text-slate-800">
                Questions
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {COUNTS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setQuestionCount(num)}
                    className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                      questionCount === num
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
                    }`}
                  >
                    {num} Qs
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={generating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-soft transition hover:from-indigo-700 hover:to-violet-700 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating {questionCount} questions with Sarvam 105B...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Start Quiz
              </>
            )}
          </button>
        </form>
      </div>

      {/* Previous Attempts */}
      <div className="space-y-4 lg:col-span-5">
        <div className="flex items-center gap-2 pt-1">
          <History className="h-4 w-4 text-indigo-600" />
          <h3 className="text-base font-bold text-slate-900">
            Previous Quiz Attempts ({history.length})
          </h3>
        </div>

        {loadingInit ? (
          <div className="flex items-center justify-center rounded-3xl border border-indigo-100 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
            Loading attempts...
          </div>
        ) : history.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-indigo-200 bg-white p-8 text-center">
            <Trophy className="mx-auto h-7 w-7 text-indigo-300" />
            <p className="mt-3 text-sm font-semibold text-slate-800">
              No quizzes taken yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Start your first quiz to test your knowledge and track weak topics.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((item) => {
              const completed = item.status === 'completed';
              return (
                <div
                  key={item.id}
                  onClick={() => handleOpenQuiz(item)}
                  className="cursor-pointer rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm transition hover:border-indigo-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-indigo-700">
                          {item.skill_name}
                        </span>
                        <span className="text-slate-400">{item.difficulty}</span>
                        <span className="text-slate-400">· {item.question_count} Qs</span>
                      </div>
                      <h4 className="mt-1.5 truncate text-sm font-bold text-slate-900">
                        {item.title}
                      </h4>
                      <p className="mt-1 text-xs text-slate-500">
                        {completed
                          ? `Score: ${item.score_percent}% (${item.correct_count}/${item.question_count} correct)`
                          : 'In progress — click to resume'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {!completed && (
                        <span className="rounded-lg bg-indigo-50 p-1.5 text-indigo-600">
                          <Play className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteQuiz(item.id);
                        }}
                        disabled={deletingId === item.id}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Delete quiz"
                      >
                        {deletingId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
