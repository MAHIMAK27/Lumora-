const API_BASE = '/api';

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
