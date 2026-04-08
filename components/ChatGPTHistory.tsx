'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot, doc, getDocs } from 'firebase/firestore';
import { ChatGPTSession, ChatGPTLog, User } from '@/types';
import { format } from 'date-fns';
import { 
  ArrowLeft, 
  Bot, 
  User as UserIcon, 
  AlertTriangle, 
  Eye, 
  EyeOff, 
  Sparkles, 
  Loader2,
  ChevronRight,
  MessageSquare,
  History
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.NEXT_PUBLIC_GEMINI_API_KEY });

interface ChatGPTHistoryProps {
  profile: User;
  onBack: () => void;
}

export default function ChatGPTHistory({ profile, onBack }: ChatGPTHistoryProps) {
  const [sessions, setSessions] = useState<ChatGPTSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatGPTSession | null>(null);
  const [logs, setLogs] = useState<ChatGPTLog[]>([]);
  const [showRaw, setShowRaw] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'chatgpt_sessions'),
      where('userId', '==', profile.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const fetched = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChatGPTSession));
      setSessions(fetched);
    });

    return () => unsubscribe();
  }, [profile.uid]);

  useEffect(() => {
    if (!activeSession) return;

    const q = query(
      collection(db, 'chatgpt_logs'),
      where('sessionId', '==', activeSession.id),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const fetched = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChatGPTLog));
      setLogs(fetched);
      setSummary(activeSession.summary || null);
    });

    return () => unsubscribe();
  }, [activeSession]);

  const safeDecode = (str: string) => {
    try {
      return decodeURIComponent(escape(atob(str)));
    } catch (e) {
      return str;
    }
  };

  const generateSummary = async () => {
    if (!activeSession || logs.length === 0) return;
    setIsSummarizing(true);
    try {
      const conversation = logs.map(l => `${l.role.toUpperCase()}: ${safeDecode(l.content)}`).join('\n\n');
      
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `
          Please provide a constructive, safe, and helpful summary of the following "brutally honest" ChatGPT session. 
          The session contains deep personality insights and potentially harsh descriptions. 
          Your goal is to extract the core behavioral patterns and insights that are useful for mediation, 
          while filtering out unnecessary vitriol or overly distressing language.
          
          CONVERSATION:
          ${conversation}
        `,
      });

      const text = response.text || 'Failed to generate summary.';
      setSummary(text);
      
      const { updateDoc } = await import('firebase/firestore');
      await updateDoc(doc(db, 'chatgpt_sessions', activeSession.id), {
        summary: text
      });
    } catch (err) {
      console.error('Summary error:', err);
    }
    setIsSummarizing(false);
  };

  if (activeSession) {
    return (
      <div className="flex flex-col h-full bg-zinc-50 -mx-4 md:-mx-6 px-4 md:px-6">
        <div className="flex items-center gap-4 py-4 border-b border-zinc-200 bg-zinc-50 sticky top-0 z-10">
          <button onClick={() => setActiveSession(null)} className="p-2 hover:bg-zinc-200 rounded-full transition-colors">
            <ArrowLeft className="w-5 h-5 text-zinc-600" />
          </button>
          <div className="flex-1">
            <h2 className="font-semibold text-zinc-900 truncate">{activeSession.title}</h2>
            <p className="text-xs text-zinc-500">
              {format(activeSession.createdAt?.toDate ? activeSession.createdAt.toDate() : new Date(), 'MMM d, h:mm a')}
            </p>
          </div>
          <button 
            onClick={() => setShowRaw(!showRaw)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              showRaw ? 'bg-amber-100 text-amber-700 hover:bg-amber-200' : 'bg-zinc-200 text-zinc-700 hover:bg-zinc-300'
            }`}
          >
            {showRaw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            {showRaw ? 'Hide Raw Data' : 'View Raw Data'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-6 space-y-6">
          {!showRaw && (
            <div className="space-y-6">
              <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-sm text-amber-900 leading-relaxed">
                  <span className="font-bold">Privacy Warning:</span> Raw session data contains &quot;brutally honest&quot; descriptions that may be inaccurate or unpleasant to read. We recommend using the AI Summary instead.
                </div>
              </div>

              {summary ? (
                <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-sm">
                  <h3 className="text-sm font-bold text-indigo-600 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <Sparkles className="w-4 h-4" />
                    AI Mediator Summary
                  </h3>
                  <div className="prose prose-sm max-w-none text-zinc-800 leading-relaxed">
                    <ReactMarkdown>{summary}</ReactMarkdown>
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 bg-white rounded-2xl border border-zinc-200 border-dashed">
                  <Bot className="w-12 h-12 text-indigo-300 mx-auto mb-4" />
                  <p className="text-zinc-500 mb-6">No summary generated for this session yet.</p>
                  <button
                    onClick={generateSummary}
                    disabled={isSummarizing}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-medium transition-colors"
                  >
                    {isSummarizing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
                    Generate AI Summary
                  </button>
                </div>
              )}
            </div>
          )}

          {showRaw && (
            <div className="space-y-4">
              {logs.map((log) => (
                <div key={log.id} className={`flex gap-3 ${log.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    log.role === 'assistant' ? 'bg-indigo-100 text-indigo-600' : 'bg-zinc-200 text-zinc-600'
                  }`}>
                    {log.role === 'assistant' ? <Bot className="w-5 h-5" /> : <UserIcon className="w-5 h-5" />}
                  </div>
                  <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                    log.role === 'assistant' ? 'bg-white border border-zinc-200 text-zinc-800' : 'bg-zinc-800 text-zinc-100'
                  }`}>
                    <div className="text-[10px] opacity-50 mb-1 uppercase tracking-wider font-bold">
                      {log.role === 'assistant' ? 'ChatGPT' : 'Mediator (as You)'}
                    </div>
                    <div className="text-sm leading-relaxed whitespace-pre-wrap">
                      {safeDecode(log.content)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-4 py-4 border-b border-zinc-200 sticky top-0 bg-white z-10">
        <button onClick={onBack} className="p-2 hover:bg-zinc-100 rounded-full transition-colors">
          <ArrowLeft className="w-5 h-5 text-zinc-600" />
        </button>
        <h2 className="text-xl font-bold text-zinc-900">ChatGPT Session History</h2>
      </div>

      <div className="flex-1 overflow-y-auto py-6 space-y-4">
        {sessions.length === 0 ? (
          <div className="text-center py-12 bg-zinc-50 rounded-2xl border border-zinc-200 border-dashed">
            <History className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
            <p className="text-zinc-500">No ChatGPT sessions recorded yet.</p>
          </div>
        ) : (
          <div className="grid gap-3">
            {sessions.map((session) => (
              <button
                key={session.id}
                onClick={() => setActiveSession(session)}
                className="w-full text-left bg-white p-4 rounded-xl border border-zinc-200 hover:border-indigo-300 transition-colors flex items-center justify-between group"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-medium text-zinc-900 group-hover:text-indigo-600 transition-colors">
                      {session.title}
                    </h4>
                    <p className="text-xs text-zinc-500">
                      {format(session.createdAt?.toDate ? session.createdAt.toDate() : new Date(), 'MMM d, yyyy • h:mm a')}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-zinc-300 group-hover:text-indigo-400" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
