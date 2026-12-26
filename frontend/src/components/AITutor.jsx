import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  MessageSquareText,
  Sparkles,
  BookOpen,
  History,
  X,
  Bot,
  User,
  Mic,
  Square,
  Volume2,
  Pause,
  Play,
  RotateCcw,
  Globe,
} from 'lucide-react';
import {
  deleteTutorConversation,
  fetchRoadmaps,
  fetchTutorConversation,
  fetchTutorConversations,
  fetchVoiceLanguages,
  sendTutorMessage,
  synthesizeSpeech,
  transcribeAudio,
} from '../api.js';

const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

function buildSuggestedQuestions(skillName, topic) {
  const target = topic || skillName || 'this topic';
  return [
    `Explain ${target} in simple steps with a real-world example.`,
    `Give me a small practical exercise to practice ${target}.`,
    `What are the most common mistakes beginners make with ${target}?`,
    `Show me a quick code example demonstrating ${target}.`,
  ];
}

function renderInlineFormatting(text) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[12px] text-indigo-700"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function MessageContent({ content, isUser }) {
  if (isUser) {
    return <p className="whitespace-pre-wrap text-sm leading-relaxed">{content}</p>;
  }

  const segments = content.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-slate-700">
      {segments.map((segment, idx) => {
        if (segment.startsWith('```') && segment.endsWith('```')) {
          const inner = segment.slice(3, -3);
          const firstNewline = inner.indexOf('\n');
          const lang = firstNewline !== -1 ? inner.slice(0, firstNewline).trim() : '';
          const code = firstNewline !== -1 ? inner.slice(firstNewline + 1) : inner;
          return (
            <div
              key={idx}
              className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900 text-slate-100"
            >
              {lang && (
                <div className="border-b border-slate-800 px-3 py-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  {lang}
                </div>
              )}
              <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed">
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        const trimmed = segment.trim();
        if (!trimmed) return null;
        return (
          <p key={idx} className="whitespace-pre-wrap">
            {renderInlineFormatting(trimmed)}
          </p>
        );
      })}
    </div>
  );
}

export default function AITutor() {
  const [conversations, setConversations] = useState([]);
  const [roadmaps, setRoadmaps] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);

  // Context selection (used when starting a new conversation)
  const [selectedRoadmapId, setSelectedRoadmapId] = useState('');
  const [selectedDay, setSelectedDay] = useState('');
  const [skillName, setSkillName] = useState('Python');
  const [level, setLevel] = useState('Beginner');
  const [learningGoal, setLearningGoal] = useState('');

  // Input & UI states
  const [input, setInput] = useState('');
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingConv, setLoadingConv] = useState(false);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);

  // Voice states (Saaras STT & Bulbul TTS)
  const [voiceLanguages, setVoiceLanguages] = useState([
    { code: 'en-IN', label: 'English (India)' },
  ]);
  const [languageCode, setLanguageCode] = useState('en-IN');
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [transcriptNotice, setTranscriptNotice] = useState('');

  // Audio playback state (single active audio at a time)
  const [ttsLoadingId, setTtsLoadingId] = useState(null);
  const [playingMsgId, setPlayingMsgId] = useState(null);
  const [pausedMsgId, setPausedMsgId] = useState(null);
  const [audioCache, setAudioCache] = useState({});

  const messagesEndRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const activeAudioRef = useRef(null);

  const stopAllAudio = () => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.currentTime = 0;
      activeAudioRef.current = null;
    }
    setPlayingMsgId(null);
    setPausedMsgId(null);
  };

  const stopRecordingCleanup = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setRecording(false);
    setRecordSeconds(0);
  };

  useEffect(() => {
    return () => {
      stopAllAudio();
      stopRecordingCleanup();
    };
  }, []);

  const selectedRoadmap = roadmaps.find((r) => String(r.id) === String(selectedRoadmapId));
  const selectedDayObj = selectedRoadmap?.days?.find(
    (d) => String(d.day) === String(selectedDay)
  );

  useEffect(() => {
    let mounted = true;
    const loadInitial = async () => {
      setLoadingInit(true);
      setError('');
      try {
        const [convList, roadmapList, voiceData] = await Promise.all([
          fetchTutorConversations(),
          fetchRoadmaps(),
          fetchVoiceLanguages().catch(() => null),
        ]);
        if (!mounted) return;
        setConversations(convList);
        setRoadmaps(roadmapList);
        if (voiceData?.languages?.length > 0) {
          setVoiceLanguages(voiceData.languages);
        }
        if (roadmapList.length > 0) {
          setSelectedRoadmapId(String(roadmapList[0].id));
          setSkillName(roadmapList[0].skill_name);
          setLevel(roadmapList[0].level);
          setLearningGoal(roadmapList[0].learning_goal);
        }
      } catch (err) {
        if (!mounted) return;
        setError(
          err.message ||
            'Could not load AI Tutor data. Please ensure the FastAPI backend is running.'
        );
      } finally {
        if (mounted) setLoadingInit(false);
      }
    };
    loadInitial();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleSelectRoadmap = (roadmapId) => {
    setSelectedRoadmapId(roadmapId);
    setSelectedDay('');
    const found = roadmaps.find((r) => String(r.id) === String(roadmapId));
    if (found) {
      setSkillName(found.skill_name);
      setLevel(found.level);
      setLearningGoal(found.learning_goal);
    }
  };

  const handleNewConversation = () => {
    setActiveConversation(null);
    setMessages([]);
    setInput('');
    setError('');
    setHistoryOpen(false);
  };

  const handleOpenConversation = async (conv) => {
    setLoadingConv(true);
    setError('');
    setHistoryOpen(false);
    try {
      const full = await fetchTutorConversation(conv.id);
      setActiveConversation(full);
      setMessages(full.messages || []);
    } catch (err) {
      setError(err.message || 'Could not load conversation.');
    } finally {
      setLoadingConv(false);
    }
  };

  const handleDeleteConversation = async (id) => {
    if (deletingId) return;
    setDeletingId(id);
    setError('');
    try {
      await deleteTutorConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversation?.id === id) {
        setActiveConversation(null);
        setMessages([]);
      }
    } catch (err) {
      setError(err.message || 'Could not delete conversation.');
    } finally {
      setDeletingId(null);
    }
  };

  const submitMessage = async (textToSend) => {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed) {
      setError('Please enter a question before sending.');
      return;
    }
    if (sending) return;

    setError('');
    setSending(true);
    setInput('');

    const tempUserId = `temp-${Date.now()}`;
    const optimisticUserMsg = {
      id: tempUserId,
      role: 'user',
      content: trimmed,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const payload = {
        message: trimmed,
      };
      if (activeConversation) {
        payload.conversation_id = activeConversation.id;
      } else {
        payload.skill_name = skillName.trim() || 'General Learning';
        payload.level = level;
        payload.learning_goal = learningGoal.trim() || undefined;
        if (selectedRoadmapId) {
          payload.roadmap_id = Number(selectedRoadmapId);
        }
        if (selectedDayObj) {
          payload.day_number = selectedDayObj.day;
          payload.topic = selectedDayObj.topic;
        }
      }

      const result = await sendTutorMessage(payload);
      const updatedConv = result.conversation;
      setActiveConversation(updatedConv);
      setMessages(updatedConv.messages || []);
      setConversations((prev) => {
        const rest = prev.filter((c) => c.id !== updatedConv.id);
        return [updatedConv, ...rest];
      });
    } catch (err) {
      // Remove optimistic message and restore input so the user never sees fake/unsaved turns
      setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
      setInput(trimmed);
      setError(
        err.message ||
          'Failed to get a response from Sarvam 105B. Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    submitMessage();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
  };

  const handleToggleRecording = async () => {
    setError('');
    setTranscriptNotice('');

    if (recording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Audio recording is not supported in this browser. Please type your question instead.');
      return;
    }

    stopAllAudio();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')
        ? 'audio/ogg;codecs=opus'
        : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const recordedMime = recorder.mimeType || 'audio/webm';
        const ext = recordedMime.includes('ogg') ? 'ogg' : recordedMime.includes('mp4') ? 'm4a' : 'webm';
        const blob = new Blob(audioChunksRef.current, { type: recordedMime });
        stopRecordingCleanup();

        if (blob.size === 0) {
          setError('No audio was captured. Please try recording again.');
          return;
        }

        setTranscribing(true);
        try {
          const result = await transcribeAudio(blob, `question.${ext}`, languageCode);
          setInput((prev) => (prev.trim() ? `${prev.trim()} ${result.transcript}` : result.transcript));
          setTranscriptNotice('Transcribed by Sarvam Saaras — review or edit below before sending.');
        } catch (err) {
          setError(err.message || 'Could not transcribe audio with Sarvam Saaras.');
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((prev) => {
          // Sarvam REST STT accepts up to 30 seconds per clip
          if (prev + 1 >= 29) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
              mediaRecorderRef.current.stop();
            }
            return 29;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      stopRecordingCleanup();
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setError('Microphone permission was denied. Please allow microphone access in your browser settings or type your question.');
      } else if (err?.name === 'NotFoundError') {
        setError('No microphone was found on this device. Please type your question instead.');
      } else {
        setError('Could not start audio recording. Please check your microphone and try again.');
      }
    }
  };

  const playBase64Audio = (msgId, dataUrl) => {
    stopAllAudio();
    const audio = new Audio(dataUrl);
    activeAudioRef.current = audio;
    setPlayingMsgId(msgId);
    setPausedMsgId(null);

    audio.onended = () => {
      setPlayingMsgId(null);
      setPausedMsgId(null);
      activeAudioRef.current = null;
    };
    audio.onerror = () => {
      setPlayingMsgId(null);
      setPausedMsgId(null);
      activeAudioRef.current = null;
      setError('Could not play the generated audio.');
    };
    audio.play().catch(() => {
      setPlayingMsgId(null);
      setPausedMsgId(null);
      setError('Browser blocked audio playback. Please click Listen again.');
    });
  };

  const handleListen = async (msg) => {
    setError('');
    const msgId = msg.id;

    // If this message is currently playing, pause it
    if (playingMsgId === msgId && activeAudioRef.current) {
      activeAudioRef.current.pause();
      setPlayingMsgId(null);
      setPausedMsgId(msgId);
      return;
    }

    // If this message is paused, resume it
    if (pausedMsgId === msgId && activeAudioRef.current) {
      activeAudioRef.current.play().catch(() => {});
      setPlayingMsgId(msgId);
      setPausedMsgId(null);
      return;
    }

    // Reuse cached audio if generated for the same language
    const cacheKey = `${msgId}:${languageCode}`;
    if (audioCache[cacheKey]) {
      playBase64Audio(msgId, audioCache[cacheKey]);
      return;
    }

    stopAllAudio();
    setTtsLoadingId(msgId);
    try {
      const result = await synthesizeSpeech(msg.content, languageCode);
      const dataUrl = `data:${result.content_type || 'audio/wav'};base64,${result.audio_base64}`;
      setAudioCache((prev) => ({ ...prev, [cacheKey]: dataUrl }));
      playBase64Audio(msgId, dataUrl);
    } catch (err) {
      setError(err.message || 'Could not generate speech with Sarvam Bulbul.');
    } finally {
      setTtsLoadingId(null);
    }
  };

  const handleReplay = (msg) => {
    const cacheKey = `${msg.id}:${languageCode}`;
    if (audioCache[cacheKey]) {
      playBase64Audio(msg.id, audioCache[cacheKey]);
    } else {
      handleListen(msg);
    }
  };

  const activeSkillLabel = activeConversation
    ? activeConversation.skill_name
    : skillName || 'General Learning';
  const activeLevelLabel = activeConversation ? activeConversation.level : level;
  const activeTopicLabel = activeConversation
    ? activeConversation.topic
    : selectedDayObj?.topic || null;

  const suggestions = buildSuggestedQuestions(activeSkillLabel, activeTopicLabel);

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Mobile History Drawer Overlay */}
      {historyOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 lg:hidden"
          onClick={() => setHistoryOpen(false)}
        />
      )}

      {/* Conversation History Sidebar */}
      <aside
        className={`fixed inset-y-0 right-0 z-50 flex w-72 flex-col border-l border-indigo-100 bg-white p-4 shadow-xl transition-transform lg:static lg:z-auto lg:col-span-4 lg:w-auto lg:translate-x-0 lg:rounded-3xl lg:border lg:shadow-sm ${
          historyOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">Conversations</h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleNewConversation}
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
              aria-label="Close history"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 flex-1 space-y-2 overflow-y-auto pr-0.5 lg:max-h-[560px]">
          {loadingInit ? (
            <div className="flex items-center justify-center py-10 text-xs text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-500" />
              Loading history...
            </div>
          ) : conversations.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-indigo-100 bg-slate-50/60 p-5 text-center">
              <MessageSquareText className="mx-auto h-5 w-5 text-indigo-300" />
              <p className="mt-2 text-xs text-slate-500">
                No saved conversations yet. Ask your first question to start.
              </p>
            </div>
          ) : (
            conversations.map((conv) => {
              const selected = activeConversation?.id === conv.id;
              return (
                <div
                  key={conv.id}
                  onClick={() => handleOpenConversation(conv)}
                  className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                    selected
                      ? 'border-indigo-400 bg-indigo-50/80 shadow-xs'
                      : 'border-slate-100 bg-slate-50/40 hover:border-indigo-200 hover:bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {conv.title}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-md bg-white px-2 py-0.5 font-medium text-indigo-700 shadow-xs">
                          {conv.skill_name}
                        </span>
                        <span className="text-slate-400">{conv.level}</span>
                        {conv.day_number && (
                          <span className="text-slate-400">· D{conv.day_number}</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteConversation(conv.id);
                      }}
                      disabled={deletingId === conv.id}
                      className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Delete conversation"
                    >
                      {deletingId === conv.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="flex min-h-[600px] flex-col overflow-hidden rounded-3xl border border-indigo-100 bg-white shadow-card lg:col-span-8">
        {/* Chat Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-50 bg-gradient-to-r from-indigo-50/60 via-white to-sky-50/40 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-500 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Lumora AI Tutor
              </h2>
              <p className="text-xs text-slate-500">
                {activeSkillLabel} · {activeLevelLabel}
                {activeTopicLabel ? ` · ${activeTopicLabel}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-100 bg-white px-2.5 py-1.5 text-xs text-slate-700">
              <Globe className="h-3.5 w-3.5 text-indigo-500" />
              <select
                value={languageCode}
                onChange={(e) => {
                  stopAllAudio();
                  setLanguageCode(e.target.value);
                }}
                aria-label="Voice language"
                className="bg-transparent text-xs font-medium text-slate-700 outline-none"
              >
                {voiceLanguages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </label>
            {activeConversation && (
              <button
                type="button"
                onClick={() => handleDeleteConversation(activeConversation.id)}
                disabled={deletingId === activeConversation.id || sending}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 lg:hidden"
            >
              <History className="h-3.5 w-3.5" />
              History
            </button>
          </div>
        </div>

        {/* Context Selector (shown when starting a new conversation) */}
        {!activeConversation && (
          <div className="border-b border-indigo-50 bg-slate-50/50 px-5 py-3.5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <BookOpen className="h-3 w-3 text-indigo-500" />
                  Roadmap Context
                </label>
                <select
                  value={selectedRoadmapId}
                  onChange={(e) => handleSelectRoadmap(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                >
                  <option value="">No roadmap (custom skill)</option>
                  {roadmaps.map((rm) => (
                    <option key={rm.id} value={rm.id}>
                      {rm.skill_name} ({rm.level}, {rm.duration_days}d)
                    </option>
                  ))}
                </select>
              </div>

              {selectedRoadmap ? (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Current Day / Topic
                  </label>
                  <select
                    value={selectedDay}
                    onChange={(e) => setSelectedDay(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="">All topics in roadmap</option>
                    {selectedRoadmap.days.map((d) => (
                      <option key={d.day} value={d.day}>
                        Day {d.day}: {d.topic}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Skill
                  </label>
                  <input
                    type="text"
                    value={skillName}
                    onChange={(e) => setSkillName(e.target.value)}
                    placeholder="e.g. Python, SQL..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Level
                </label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                >
                  {LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Messages Area */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {loadingConv ? (
            <div className="flex h-full items-center justify-center py-16 text-sm text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
              Opening conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="mx-auto max-w-xl py-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <Bot className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900">
                Ask anything about {activeTopicLabel || activeSkillLabel}
              </h3>
              <p className="mt-1.5 text-sm text-slate-500">
                Powered by Sarvam 105B. Explanations adapt to your{' '}
                {activeLevelLabel.toLowerCase()} level and remember follow-up
                questions.
              </p>

              <div className="mt-6 grid gap-2.5 text-left sm:grid-cols-2">
                {suggestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sending}
                    onClick={() => submitMessage(q)}
                    className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-3.5 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-900"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-500 text-white shadow-xs">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                      isUser
                        ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                        : 'border border-indigo-100/80 bg-slate-50/80 text-slate-800'
                    }`}
                  >
                    <MessageContent content={msg.content} isUser={isUser} />
                    {!isUser && (
                      <div className="mt-2.5 flex items-center gap-2 border-t border-indigo-100/70 pt-2">
                        <button
                          type="button"
                          onClick={() => handleListen(msg)}
                          disabled={ttsLoadingId === msg.id}
                          className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-100 transition hover:bg-indigo-50 disabled:opacity-60"
                        >
                          {ttsLoadingId === msg.id ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Generating...
                            </>
                          ) : playingMsgId === msg.id ? (
                            <>
                              <Pause className="h-3 w-3" />
                              Pause
                            </>
                          ) : pausedMsgId === msg.id ? (
                            <>
                              <Play className="h-3 w-3" />
                              Resume
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3 w-3" />
                              Listen
                            </>
                          )}
                        </button>
                        {audioCache[`${msg.id}:${languageCode}`] && (
                          <button
                            type="button"
                            onClick={() => handleReplay(msg)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Replay
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-500 text-white">
                <Bot className="h-4 w-4" />
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-xs font-medium text-indigo-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Thinking with Sarvam 105B...
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Error Banner */}
        {error && (
          <div className="mx-5 mb-2 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Transcript / Voice Status Notice */}
        {(recording || transcribing || transcriptNotice) && (
          <div className="mx-5 mb-2 flex items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3.5 py-2 text-xs text-indigo-800">
            <span className="inline-flex items-center gap-2 font-medium">
              {recording && (
                <>
                  <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                  Recording voice question ({recordSeconds}s / 30s) — click Stop when done.
                </>
              )}
              {!recording && transcribing && (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                  Transcribing with Sarvam Saaras...
                </>
              )}
              {!recording && !transcribing && transcriptNotice}
            </span>
            {!recording && !transcribing && transcriptNotice && (
              <button
                type="button"
                onClick={() => setTranscriptNotice('')}
                className="text-indigo-500 hover:text-indigo-700"
                aria-label="Dismiss notice"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Message Input */}
        <form
          onSubmit={(e) => {
            setTranscriptNotice('');
            handleFormSubmit(e);
          }}
          className="border-t border-indigo-50 bg-white px-5 py-3.5"
        >
          <div className="flex items-end gap-2.5">
            <button
              type="button"
              onClick={handleToggleRecording}
              disabled={sending || transcribing}
              title={recording ? 'Stop recording' : 'Record voice question (Saaras STT)'}
              aria-label={recording ? 'Stop recording' : 'Record voice question'}
              className={`inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-2xl border transition disabled:opacity-50 ${
                recording
                  ? 'border-rose-300 bg-rose-50 text-rose-600 hover:bg-rose-100'
                  : 'border-indigo-200 bg-indigo-50/60 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              {recording ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-4 w-4" />}
            </button>
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) setTranscriptNotice('');
                handleKeyDown(e);
              }}
              disabled={sending || transcribing}
              placeholder="Ask or record a question... (Enter to send)"
              className="max-h-32 min-h-[44px] flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || transcribing || recording || !input.trim()}
              className="inline-flex h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:from-indigo-700 hover:to-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Send</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
