const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || 'https://lumora-kpa1.onrender.com/api'
).replace(/\/$/, '');

async function parseError(response) {
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string') return data.detail;
    if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
      return data.detail[0].msg;
    }
  } catch {
    // fall through
  }
  return `Request failed with status ${response.status}.`;
}

export async function fetchRoadmaps() {
  const response = await fetch(`${API_BASE}/roadmaps`);
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  const data = await response.json();
  return data.roadmaps || [];
}

export async function generateRoadmap(payload) {
  const response = await fetch(`${API_BASE}/roadmaps/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function deleteRoadmap(id) {
  const response = await fetch(`${API_BASE}/roadmaps/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function fetchTutorConversations() {
  const response = await fetch(`${API_BASE}/tutor/conversations`);
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  const data = await response.json();
  return data.conversations || [];
}

export async function fetchTutorConversation(id) {
  const response = await fetch(`${API_BASE}/tutor/conversations/${id}`);
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function sendTutorMessage(payload) {
  const response = await fetch(`${API_BASE}/tutor/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function deleteTutorConversation(id) {
  const response = await fetch(`${API_BASE}/tutor/conversations/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function fetchQuizzes() {
  const response = await fetch(`${API_BASE}/quizzes`);
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  const data = await response.json();
  return data.quizzes || [];
}

export async function fetchQuiz(id) {
  const response = await fetch(`${API_BASE}/quizzes/${id}`);
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function generateQuiz(payload) {
  const response = await fetch(`${API_BASE}/quizzes/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function submitQuiz(id, answers) {
  const response = await fetch(`${API_BASE}/quizzes/${id}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function deleteQuiz(id) {
  const response = await fetch(`${API_BASE}/quizzes/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function fetchVoiceLanguages() {
  const response = await fetch(`${API_BASE}/voice/languages`);
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function transcribeAudio(blob, filename = 'recording.webm', languageCode = 'en-IN') {
  const formData = new FormData();
  formData.append('file', blob, filename);
  formData.append('language_code', languageCode);

  const response = await fetch(`${API_BASE}/voice/transcribe`, {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function synthesizeSpeech(text, languageCode = 'en-IN') {
  const response = await fetch(`${API_BASE}/voice/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, language_code: languageCode }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function toggleRoadmapDayComplete(roadmapId, dayNumber, completed, studyMinutes) {
  const response = await fetch(`${API_BASE}/roadmaps/${roadmapId}/days/${dayNumber}/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      completed,
      study_minutes: studyMinutes ?? null,
    }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function fetchProgressOverview() {
  const response = await fetch(`${API_BASE}/progress/overview`);
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function logStudySession(payload) {
  const response = await fetch(`${API_BASE}/progress/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}
