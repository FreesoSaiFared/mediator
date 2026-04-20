'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User, Commitment } from '@/types';
import { format } from 'date-fns';
import { ArrowLeft, Mic, Send, Square, Bot, User as UserIcon, Loader2, CheckCircle2, Sparkles, History, ThumbsUp, ThumbsDown, Edit3 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { useCommitmentChat } from '@/hooks/useCommitmentChat';

export default function CommitmentDetail({ commitment, profile, onBack }: { commitment: Commitment; profile: User; onBack: () => void }) {
  const { 
    events, 
    drafts, 
    partnerProfile, 
    couple,
    isAiTyping, 
    sendMessage, 
    approveDraft 
  } = useCommitmentChat(commitment, profile);

  const [inputText, setInputText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [editedText, setEditedText] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [events, drafts]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        recognitionRef.current = new SpeechRecognition();
        recognitionRef.current.continuous = true;
        recognitionRef.current.interimResults = true;
        recognitionRef.current.onresult = (event: any) => {
          let finalTranscript = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) finalTranscript += event.results[i][0].transcript;
          }
          if (finalTranscript) setInputText((prev) => prev + ' ' + finalTranscript);
        };
        recognitionRef.current.onerror = () => setIsRecording(false);
        recognitionRef.current.onend = () => setIsRecording(false);
      }
    }
  }, []);

  const toggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
    } else {
      setInputText('');
      recognitionRef.current?.start();
      setIsRecording(true);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim()) return;
    const text = inputText.trim();
    setInputText('');
    if (isRecording) {
      recognitionRef.current?.stop();
    }
    await sendMessage(text);
  };

  return (
    <div className="flex flex-col h-full bg-zinc-50 -mx-4 md:-mx-6 px-4 md:px-6 relative overflow-hidden">
      <div className="flex items-center gap-4 py-4 border-b border-zinc-200 bg-zinc-50 sticky top-0 z-10">
        <button onClick={onBack} className="p-2 hover:bg-zinc-200 rounded-full transition-colors">
          <ArrowLeft className="w-5 h-5 text-zinc-600" />
        </button>
        <div className="flex-1">
          <h2 className="font-semibold text-zinc-900 truncate leading-tight">{commitment.title}</h2>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">{commitment.stage || 'proposal'}</span>
            <span className="w-1 h-1 rounded-full bg-zinc-300" />
            <span className="text-[10px] text-zinc-500 uppercase tracking-wider">Commitment Session</span>
            
            {couple && (
              <>
                <span className="w-1 h-1 rounded-full bg-zinc-300" />
                <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider font-bold">
                  <span className={commitment.explicitConsentUser1 === 'yes' ? 'text-emerald-600' : commitment.explicitConsentUser1 === 'no' ? 'text-red-600' : 'text-amber-600'}>
                    {couple.user1Id === profile.uid ? 'You' : (partnerProfile?.displayName || 'Partner')}: {commitment.explicitConsentUser1 || 'pending'}
                  </span>
                  <span className="text-zinc-300">|</span>
                  <span className={commitment.explicitConsentUser2 === 'yes' ? 'text-emerald-600' : commitment.explicitConsentUser2 === 'no' ? 'text-red-600' : 'text-amber-600'}>
                    {couple.user2Id === profile.uid ? 'You' : (partnerProfile?.displayName || 'Partner')}: {commitment.explicitConsentUser2 || 'pending'}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
        <button 
          onClick={() => setShowHistory(!showHistory)}
          className={`p-2 rounded-full transition-colors ${showHistory ? 'bg-indigo-100 text-indigo-600' : 'hover:bg-zinc-200 text-zinc-600'}`}
          title="Toggle Event History"
        >
          <History className="w-5 h-5" />
        </button>
      </div>

      {showHistory && (
        <div className="bg-white border-b border-zinc-200 p-4 max-h-64 overflow-y-auto shadow-inner">
          <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">Event History</h3>
          <div className="space-y-3">
            {events.map(event => {
              const actorName = event.actorId === profile.uid ? 'You' : (event.actorId === 'ai' ? 'AI Mediator' : (partnerProfile?.displayName || 'Partner'));
              return (
                <div key={`hist-${event.id}`} className="flex items-start justify-between text-sm border-b border-zinc-100 pb-2 last:border-0 last:pb-0">
                  <div>
                    <span className="font-medium text-zinc-900">{actorName}</span>
                    <span className="text-zinc-500 mx-2">did</span>
                    <span className="font-mono text-xs bg-zinc-100 px-1.5 py-0.5 rounded text-zinc-700">{event.type}</span>
                  </div>
                  <div className="text-xs text-zinc-400 whitespace-nowrap ml-4">
                    {event.createdAt?.toDate ? format(event.createdAt.toDate(), 'MMM d, h:mm a') : 'Just now'}
                  </div>
                </div>
              );
            })}
            {events.length === 0 && (
              <div className="text-sm text-zinc-500 italic">No events recorded yet.</div>
            )}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto py-6 space-y-6">
        <AnimatePresence mode="popLayout">
          {commitment.outcomeSummary && (
            <motion.div 
              key="status-summary"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 mb-4 flex items-start gap-3"
            >
              <Bot className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
              <div className="text-sm text-indigo-900 leading-relaxed">
                <span className="font-semibold">Where we stand:</span> {commitment.outcomeSummary}
              </div>
            </motion.div>
          )}

          {events.map((event) => {
            const isMe = event.actorId === profile.uid;
            const isAi = event.actorId === 'ai';

            return (
              <motion.div 
                key={event.id} 
                layout
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className={`flex gap-3 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}
              >
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  isAi ? 'bg-indigo-100 text-indigo-600' : 'bg-zinc-200 text-zinc-600'
                }`}>
                  {isAi ? <Bot className="w-5 h-5" /> : <UserIcon className="w-5 h-5" />}
                </div>
                <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                  isAi ? 'bg-white border border-zinc-200 text-zinc-800 shadow-sm' : 'bg-indigo-600 text-white shadow-md'
                }`}>
                  <div className="text-[10px] opacity-70 mb-1 font-bold uppercase tracking-wider">
                    {isAi ? 'AI Mediator' : 'You'} • {event.createdAt?.toDate ? format(event.createdAt.toDate(), 'h:mm a') : 'Now'}
                  </div>
                  <div className="prose prose-sm max-w-none prose-p:leading-relaxed">
                    <ReactMarkdown>{event.text || ''}</ReactMarkdown>
                  </div>
                </div>
              </motion.div>
            );
          })}

          {/* Draft Approval UI */}
          {drafts.map((draft) => {
            const isLocked = draft.releaseAt && draft.releaseAt.toDate() > new Date();
            
            return (
              <motion.div 
                key={draft.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white border-2 border-indigo-100 rounded-2xl p-5 shadow-lg space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-indigo-600">
                    <Bot className="w-5 h-5" />
                    <span className="text-xs font-bold uppercase tracking-widest">Proposed Message for Partner</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {isLocked && (
                      <span className="text-[10px] bg-red-50 text-red-600 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" /> COOLING DOWN
                      </span>
                    )}
                    <span className="text-[10px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-bold">DRAFT</span>
                  </div>
                </div>

                {isLocked ? (
                  <div className="bg-zinc-50 p-4 rounded-xl border border-zinc-100 text-zinc-500 text-sm italic">
                    I&apos;ve detected some high emotional intensity in your message. I&apos;m holding this draft for a few minutes to give us both a moment to breathe. You can review it shortly.
                  </div>
                ) : (
                  editingDraftId === draft.id ? (
                    <textarea
                      value={editedText}
                      onChange={(e) => setEditedText(e.target.value)}
                      className="w-full p-3 text-sm border border-zinc-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none min-h-[100px]"
                    />
                  ) : (
                    <div className="bg-zinc-50 p-4 rounded-xl border border-zinc-100 italic text-zinc-700 text-sm leading-relaxed">
                      &quot;{draft.messageForPartner}&quot;
                    </div>
                  )
                )}

                {!isLocked && (
                  <div className="flex items-center gap-2">
                    {editingDraftId === draft.id ? (
                      <>
                        <button 
                          onClick={() => {
                            approveDraft(draft.id, editedText);
                            setEditingDraftId(null);
                          }}
                          className="flex-1 bg-indigo-600 text-white py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 hover:bg-indigo-700 transition-colors"
                        >
                          <CheckCircle2 className="w-4 h-4" /> Save & Send
                        </button>
                        <button 
                          onClick={() => setEditingDraftId(null)}
                          className="px-4 py-2 border border-zinc-200 text-zinc-600 rounded-lg text-sm font-bold hover:bg-zinc-50 transition-colors"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button 
                          onClick={() => approveDraft(draft.id)}
                          className="flex-1 bg-emerald-600 text-white py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors"
                        >
                          <ThumbsUp className="w-4 h-4" /> Looks Good, Send
                        </button>
                        <button 
                          onClick={() => {
                            setEditingDraftId(draft.id);
                            setEditedText(draft.messageForPartner);
                          }}
                          className="px-4 py-2 border border-indigo-200 text-indigo-600 rounded-lg text-sm font-bold hover:bg-indigo-50 transition-colors flex items-center gap-2"
                        >
                          <Edit3 className="w-4 h-4" /> Edit
                        </button>
                      </>
                    )}
                  </div>
                )}
                <p className="text-[10px] text-zinc-400 text-center italic">
                  {isLocked ? 'Mediation pause active.' : 'Your partner will only see the translated message after you approve it.'}
                </p>
              </motion.div>
            );
          })}

          {isAiTyping && (
            <motion.div 
              key="ai-typing"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              layout
              className="flex gap-3 flex-row"
            >
              <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="bg-white border border-zinc-200 rounded-2xl px-4 py-3 flex flex-col gap-1 shadow-sm">
                <div className="flex items-center gap-2">
                  <div className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <motion.div
                        key={i}
                        className="w-1.5 h-1.5 bg-indigo-400 rounded-full"
                        animate={{ scale: [1, 1.2, 1], opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 1, repeat: Infinity, delay: i * 0.2, ease: "easeInOut" }}
                      />
                    ))}
                  </div>
                  <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">AI Mediator</span>
                </div>
                <span className="text-sm text-zinc-500 italic">Synthesizing perspectives...</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div ref={messagesEndRef} />
      </div>

      {commitment.status !== 'completed' && commitment.status !== 'canceled' ? (
        <div className="py-4 bg-zinc-50 border-t border-zinc-200 sticky bottom-0">
          <form onSubmit={handleSend} className="flex items-end gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleRecording}
                className={`p-3 rounded-full shrink-0 transition-colors ${
                  isRecording ? 'bg-red-100 text-red-600 hover:bg-red-200' : 'bg-zinc-200 text-zinc-600 hover:bg-zinc-300'
                }`}
              >
                {isRecording ? <Square className="w-6 h-6 fill-current" /> : <Mic className="w-6 h-6" />}
              </button>
            </div>
            <div className="flex-1 relative">
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={isRecording ? 'Listening...' : 'Type your message...'}
                className="w-full px-4 py-3 bg-white border border-zinc-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none min-h-[52px] max-h-32 shadow-sm"
                rows={1}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
              />
            </div>
            <button
              type="submit"
              disabled={!inputText.trim() || isAiTyping}
              className="p-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-full shrink-0 transition-colors shadow-md"
            >
              <Send className="w-6 h-6" />
            </button>
          </form>
        </div>
      ) : (
        <div className="py-6 bg-zinc-50 border-t border-zinc-200 sticky bottom-0 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-green-100 text-green-700 rounded-full font-medium">
            <CheckCircle2 className="w-5 h-5" />
            This commitment has been {commitment.status}.
          </div>
        </div>
      )}
    </div>
  );
}
