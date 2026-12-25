// MOCK DATA (Temporary): Used until backend SQLite + Sarvam APIs are connected.

export const MOCK_USER = {
  name: 'Learner',
  streak: 7,
  xp: 1240,
  completedLessons: 18,
  avgQuizScore: 86,
  dailyGoalMinutes: 45,
  completedMinutesToday: 30,
};

export const MOCK_LEARNING_PATHS = [
  {
    id: 'python-basics',
    title: 'Python Programming',
    level: 'Beginner',
    progress: 64,
    nextTopic: 'Functions & Modular Code',
    daysRemaining: 5,
    accent: 'from-indigo-500 to-violet-500',
  },
  {
    id: 'sql-analytics',
    title: 'SQL for Data Analytics',
    level: 'Intermediate',
    progress: 38,
    nextTopic: 'Joins & Subqueries',
    daysRemaining: 9,
    accent: 'from-sky-500 to-indigo-500',
  },
];

export const MOCK_DAILY_GOALS = [
  { id: 1, title: 'Complete Python Day 4 lesson', duration: '15 min', done: true },
  { id: 2, title: 'Ask AI Tutor 2 practice questions', duration: '15 min', done: true },
  { id: 3, title: 'Take Functions mini-quiz', duration: '15 min', done: false },
];

export const MOCK_SKILLS = [
  {
    id: 'python',
    name: 'Python',
    category: 'Programming',
    level: 'Beginner to Advanced',
    duration: '14 Days',
    description: 'Master syntax, data structures, OOP, and real-world scripting.',
  },
  {
    id: 'java',
    name: 'Java',
    category: 'Programming',
    level: 'Beginner to Advanced',
    duration: '21 Days',
    description: 'Build strong object-oriented foundations and backend logic.',
  },
  {
    id: 'sql',
    name: 'SQL',
    category: 'Data',
    level: 'Beginner to Intermediate',
    duration: '10 Days',
    description: 'Write analytical queries, joins, aggregations, and window functions.',
  },
  {
    id: 'ai-ml',
    name: 'AI / ML',
    category: 'Artificial Intelligence',
    level: 'Intermediate to Advanced',
    duration: '28 Days',
    description: 'Understand ML workflows, model evaluation, and modern LLM concepts.',
  },
  {
    id: 'data-analytics',
    name: 'Data Analytics',
    category: 'Data',
    level: 'Beginner to Intermediate',
    duration: '14 Days',
    description: 'Turn raw datasets into clear insights using structured analysis.',
  },
  {
    id: 'communication',
    name: 'Communication',
    category: 'Soft Skills',
    level: 'All Levels',
    duration: '10 Days',
    description: 'Sharpen presentations, structured writing, and interview clarity.',
  },
];
