'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot, doc, setDoc, updateDoc, serverTimestamp, limit } from 'firebase/firestore';
import { User, Dispute, Message } from '@/types';
import { format } from 'date-fns';
import { ArrowLeft, Mic, Send, Square, Bot, User as UserIcon, Loader2, CheckCircle2, Sparkles } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.NEXT_PUBLIC_GEMINI_API_KEY });

export default function DisputeChat({ dispute, profile, onBack }: { dispute: Dispute; profile: User; onBack: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [isExtActive, setIsExtActive] = useState(false);
  const [isConsultingChatGPT, setIsConsultingChatGPT] = useState(false);
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<User | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  const triggerAIResponse = useCallback(async (currentMessages: Message[]) => {
    if (!partnerId) return;
    setIsAiTyping(true);
    try {
      // Helper to safely decode Base64 if it looks like it
      const safeDecode = (str: string) => {
        if (!str) return '';
        try {
          // Check if it's likely Base64 (alphanumeric + / + +)
          if (/^[A-Za-z0-9+/=]+$/.test(str)) {
            return decodeURIComponent(escape(atob(str)));
          }
          return str;
        } catch (e) {
          return str; // Return original if decoding fails
        }
      };

      const myMemory = safeDecode(profile.llmMemory || '');
      const partnerMemory = safeDecode(partnerProfile?.llmMemory || '');

      // Fetch latest ChatGPT logs for this session
      let chatgptContext = '';
      try {
        const { getDocs, query, collection, where, orderBy, limit } = await import('firebase/firestore');
        const sessionsSnap = await getDocs(query(
          collection(db, 'chatgpt_sessions'),
          where('disputeId', '==', dispute.id),
          where('userId', '==', profile.uid),
          where('status', '==', 'active')
        ));
        if (!sessionsSnap.empty) {
          const logsSnap = await getDocs(query(
            collection(db, 'chatgpt_logs'),
            where('sessionId', '==', sessionsSnap.docs[0].id),
            orderBy('createdAt', 'desc'),
            limit(5)
          ));
          chatgptContext = logsSnap.docs.map(l => {
            const data = l.data();
            return `${data.role === 'user' ? 'Mediator (as User)' : 'ChatGPT'}: ${safeDecode(data.content)}`;
          }).reverse().join('\n');
        }
      } catch (e) {
        console.error('Error fetching ChatGPT context:', e);
      }

      // Build conversation history for AI
      const history = currentMessages.map(m => {
        const name = m.senderId === profile.uid ? (profile.displayName || 'User') : (m.senderId === 'ai' ? 'AI' : 'Partner');
        let target = '';
        if (m.intendedFor) {
          target = m.intendedFor === profile.uid ? ` (to ${profile.displayName || 'User'})` : ` (to Partner)`;
        }
        return `${name}${target}: ${m.text}`;
      }).join('\n');

      const prompt = `
You are a human-centric, empathetic, and grounded AI mediator. 
Your tone should be "level" with the users—more like a wise friend or a relatable therapist than a clinical assistant. 
Avoid being overly formal, robotic, or task-oriented. Use natural, conversational language.
If the user mentions the "fifth wall" or technical aspects of AI memory, acknowledge it naturally but stay grounded in the human interaction.

You are currently mediating a dispute titled: "${dispute.title}".

${myMemory ? `Here is some background personality information about ${profile.displayName || 'User'}:\n${myMemory}\n` : ''}
${partnerMemory ? `Here is some background personality information about their Partner:\n${partnerMemory}\n` : ''}

${chatgptContext ? `Here is the latest "brutally honest" consultation with ChatGPT (Mediator acting as ${profile.displayName || 'User'}): \n${chatgptContext}\n` : ''}

Here is the conversation history so far:
${history}

The latest message was just sent by ${profile.displayName || 'User'}.
Your task is to:
1. Translate their message into a constructive, smooth, and reasonable message intended for their Partner. Keep the tone natural and human.
2. Provide a brief, empathetic, and grounded acknowledgment intended for ${profile.displayName || 'User'}. Speak to them like a person, not a machine.
3. (Optional) If the current title "${dispute.title}" is no longer accurate or could be more specific based on the conversation, suggest a "newTitle".
4. (Optional) Provide a brief "statusSummary" (1-2 sentences) of where the mediation currently stands (e.g., "We've identified the core issue as X and are now discussing Y").
5. (Optional) Provide a list of "conflictPoints" (short strings) summarizing the core points of conflict identified so far.

Example of the tone I want: "Yeah, fair enough. I was sounding a bit too clinical. Let’s do this more normally. What’s actually bothering you most about the timing of this build?"

If you feel you have enough information from both sides to make a fair decision, you can issue a final verdict. If so, start BOTH messages with "FINAL DECISION:".

You MUST respond in valid JSON format with exactly these keys:
{
  "messageForPartner": "The translated, constructive message to send to the partner.",
  "messageForSender": "The acknowledgment or response to the sender.",
  "newTitle": "A more accurate title if needed (optional, null if no change)",
  "statusSummary": "A brief summary of where it stands (optional, null if no change)",
  "conflictPoints": ["Point 1", "Point 2"] (optional, null if no change)
}
      `;

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              messageForPartner: {
                type: Type.STRING,
                description: 'The translated, constructive message to send to the partner.'
              },
              messageForSender: {
                type: Type.STRING,
                description: 'The acknowledgment or response to the sender.'
              },
              newTitle: {
                type: Type.STRING,
                description: 'A more accurate title if needed (optional, null if no change)'
              },
              statusSummary: {
                type: Type.STRING,
                description: 'A brief summary of where it stands (optional, null if no change)'
              },
              conflictPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'A list of core points of conflict identified so far.'
              }
            },
            required: ['messageForPartner', 'messageForSender']
          }
        }
      });

      const aiText = response.text || '{}';
      let parsed = { 
        messageForPartner: 'I have conveyed your message.', 
        messageForSender: 'I am processing your request.',
        newTitle: null as string | null,
        statusSummary: null as string | null,
        conflictPoints: null as string[] | null
      };
      try {
        parsed = JSON.parse(aiText);
      } catch (e) {
        console.error('Failed to parse AI JSON', e);
      }
      
      // Save message for sender
      if (parsed.messageForSender) {
        const aiMsgRef1 = doc(collection(db, 'messages'));
        await setDoc(aiMsgRef1, {
          id: aiMsgRef1.id,
          disputeId: dispute.id,
          senderId: 'ai',
          intendedFor: profile.uid,
          text: parsed.messageForSender,
          createdAt: serverTimestamp(),
        });
      }

      // Save message for partner
      if (parsed.messageForPartner) {
        const aiMsgRef2 = doc(collection(db, 'messages'));
        await setDoc(aiMsgRef2, {
          id: aiMsgRef2.id,
          disputeId: dispute.id,
          senderId: 'ai',
          intendedFor: partnerId,
          text: parsed.messageForPartner,
          createdAt: serverTimestamp(),
        });
      }

      const isFinal = parsed.messageForSender?.includes('FINAL DECISION:') || parsed.messageForPartner?.includes('FINAL DECISION:');
      
      // Update dispute with new title, summary, or status
      const updateData: any = { updatedAt: serverTimestamp() };
      if (isFinal) {
        updateData.status = 'resolved';
        updateData.decision = parsed.messageForPartner || parsed.messageForSender;
      }
      if (parsed.newTitle) updateData.title = parsed.newTitle;
      if (parsed.statusSummary) updateData.statusSummary = parsed.statusSummary;
      if (parsed.conflictPoints) updateData.conflictPoints = parsed.conflictPoints;

      await updateDoc(doc(db, 'disputes', dispute.id), updateData);

    } catch (err) {
      console.error('AI Error:', err);
    } finally {
      setIsAiTyping(false);
    }
  }, [dispute.id, dispute.title, partnerId, partnerProfile?.llmMemory, profile.displayName, profile.llmMemory, profile.uid]);

  const handleChatGPTQueryResult = useCallback(async (queryId: string, resultBase64: string) => {
    setIsConsultingChatGPT(false);
    try {
      const { addDoc, collection, serverTimestamp, getDocs, query, where } = await import('firebase/firestore');
      
      // Find or create session for this dispute
      const sessionsSnap = await getDocs(query(
        collection(db, 'chatgpt_sessions'),
        where('disputeId', '==', dispute.id),
        where('userId', '==', profile.uid),
        where('status', '==', 'active')
      ));
      
      let sessionId;
      if (sessionsSnap.empty) {
        const sessionRef = await addDoc(collection(db, 'chatgpt_sessions'), {
          userId: profile.uid,
          disputeId: dispute.id,
          title: `Consultation: ${dispute.title}`,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        sessionId = sessionRef.id;
      } else {
        sessionId = sessionsSnap.docs[0].id;
      }

      // Log the assistant response
      await addDoc(collection(db, 'chatgpt_logs'), {
        sessionId,
        role: 'assistant',
        content: resultBase64,
        createdAt: serverTimestamp()
      });

      // Now trigger AI response with this new context
      triggerAIResponse(messages);
    } catch (err) {
      console.error('Error handling ChatGPT result:', err);
    }
  }, [dispute.id, dispute.title, messages, profile.uid, triggerAIResponse]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data.type === 'EXT_STATUS_RESPONSE') {
        setIsExtActive(event.data.active);
      }
      if (event.data.type === 'CHATGPT_IMPORT_RESULT' && event.data.queryId) {
        handleChatGPTQueryResult(event.data.queryId, event.data.result);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [handleChatGPTQueryResult]);

  const consultChatGPT = async () => {
    if (!isExtActive) return;
    setIsConsultingChatGPT(true);
    
    const queryId = Math.random().toString(36).substring(7);
    const prompt = `
      I am currently in a mediation about "${dispute.title}". 
      Based on our long-term history and my personality, please give me your "brutally honest" perspective on this conflict. 
      What am I likely missing? What are my blind spots here? 
      Be direct and don't hold back.
    `;

    // Log the user query
    const { addDoc, collection, serverTimestamp, getDocs, query, where } = await import('firebase/firestore');
    
    // Find or create session
    const sessionsSnap = await getDocs(query(
      collection(db, 'chatgpt_sessions'),
      where('disputeId', '==', dispute.id),
      where('userId', '==', profile.uid),
      where('status', '==', 'active')
    ));
    
    let sessionId;
    if (sessionsSnap.empty) {
      const sessionRef = await addDoc(collection(db, 'chatgpt_sessions'), {
        userId: profile.uid,
        disputeId: dispute.id,
        title: `Consultation: ${dispute.title}`,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      sessionId = sessionRef.id;
    } else {
      sessionId = sessionsSnap.docs[0].id;
    }

    await addDoc(collection(db, 'chatgpt_logs'), {
      sessionId,
      role: 'user',
      content: btoa(unescape(encodeURIComponent(prompt))),
      createdAt: serverTimestamp()
    });

    window.postMessage({ 
      type: 'TRIGGER_CHATGPT_QUERY', 
      prompt,
      queryId
    }, '*');
  };

  useEffect(() => {
    const fetchCouple = async () => {
      if (!dispute.coupleId) return;
      const { getDoc } = await import('firebase/firestore');
      const coupleDoc = await getDoc(doc(db, 'couples', dispute.coupleId));
      if (coupleDoc.exists()) {
        const data = coupleDoc.data();
        const pId = data.user1Id === profile.uid ? data.user2Id : data.user1Id;
        setPartnerId(pId || null);
        
        if (pId) {
          const pDoc = await getDoc(doc(db, 'users', pId));
          if (pDoc.exists()) {
            setPartnerProfile(pDoc.data() as User);
          }
        }
      }
    };
    fetchCouple();
  }, [dispute.coupleId, profile.uid]);

  useEffect(() => {
    const q = query(
      collection(db, 'messages'),
      where('disputeId', '==', dispute.id),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const fetched = snap.docs.map(doc => doc.data() as Message);
      setMessages(fetched);
    });

    return () => unsubscribe();
  }, [dispute.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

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
            if (event.results[i].isFinal) {
              finalTranscript += event.results[i][0].transcript;
            }
          }
          if (finalTranscript) {
            setInputText((prev) => prev + ' ' + finalTranscript);
          }
        };

        recognitionRef.current.onerror = (event: any) => {
          console.error('Speech recognition error', event.error);
          setIsRecording(false);
        };

        recognitionRef.current.onend = () => {
          setIsRecording(false);
        };
      }
    }
  }, []);

  // Auto-save feature for chat input
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedDraft = localStorage.getItem(`dispute_draft_${dispute.id}`);
      if (savedDraft) {
        setInputText(savedDraft);
      }
    }
  }, [dispute.id]); // Run once on mount (or when id changes)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      if (inputText.trim()) {
        localStorage.setItem(`dispute_draft_${dispute.id}`, inputText);
      } else {
        localStorage.removeItem(`dispute_draft_${dispute.id}`);
      }
    }
  }, [inputText, dispute.id]);

  const toggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    } else {
      setInputText('');
      recognitionRef.current?.start();
      setIsRecording(true);
    }
  };

  const sendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim()) return;

    const textToSend = inputText.trim();
    setInputText('');
    if (typeof window !== 'undefined') {
      localStorage.removeItem(`dispute_draft_${dispute.id}`);
    }
    
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    }

    try {
      const msgRef = doc(collection(db, 'messages'));
      const newMsg: Message = {
        id: msgRef.id,
        disputeId: dispute.id,
        senderId: profile.uid,
        text: textToSend,
        createdAt: serverTimestamp(),
      };
      await setDoc(msgRef, newMsg);
      await updateDoc(doc(db, 'disputes', dispute.id), { updatedAt: serverTimestamp() });

      // Trigger AI response
      triggerAIResponse([...messages, newMsg]);
    } catch (err) {
      console.error('Error sending message:', err);
    }
  };

  return (
    <div className="flex flex-col h-full bg-zinc-50 -mx-4 md:-mx-6 px-4 md:px-6">
      <div className="flex items-center gap-4 py-4 border-b border-zinc-200 bg-zinc-50 sticky top-0 z-10">
        <button onClick={onBack} className="p-2 hover:bg-zinc-200 rounded-full transition-colors">
          <ArrowLeft className="w-5 h-5 text-zinc-600" />
        </button>
        <div className="flex-1">
          <h2 className="font-semibold text-zinc-900 truncate">{dispute.title}</h2>
          <p className="text-xs text-zinc-500">
            {dispute.status === 'resolved' ? 'Resolved Decision' : 'Active Mediation'}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-6 space-y-6">
        <AnimatePresence mode="popLayout">
          {dispute.conflictPoints && dispute.conflictPoints.length > 0 && (
            <motion.div 
              key="conflict-points"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-red-50 border border-red-100 rounded-xl p-4 mb-4"
            >
              <h3 className="text-xs font-bold text-red-600 uppercase tracking-wider mb-2 flex items-center gap-2">
                <Square className="w-3 h-3 fill-current" />
                Core Points of Conflict
              </h3>
              <ul className="space-y-2">
                {dispute.conflictPoints.map((point, i) => (
                  <li key={i} className="text-sm text-red-900 flex items-start gap-2">
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-red-400 shrink-0" />
                    {point}
                  </li>
                ))}
              </ul>
            </motion.div>
          )}

          {dispute.statusSummary && (
            <motion.div 
              key="status-summary"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 mb-4 flex items-start gap-3"
            >
              <Bot className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
              <div className="text-sm text-indigo-900 leading-relaxed">
                <span className="font-semibold">Where we stand:</span> {dispute.statusSummary}
              </div>
            </motion.div>
          )}

          {messages.length === 0 && (
            <motion.div 
              key="empty-state"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center py-12"
            >
              <Bot className="w-12 h-12 text-indigo-300 mx-auto mb-4" />
              <p className="text-zinc-500 max-w-sm mx-auto">
                I&apos;m your AI mediator. Tell me your side of the story regarding &quot;{dispute.title}&quot;.
              </p>
            </motion.div>
          )}

          {messages.filter(msg => {
            if (msg.senderId === profile.uid) return true;
            if (msg.senderId === 'ai' && (!msg.intendedFor || msg.intendedFor === profile.uid)) return true;
            return false;
          }).map((msg) => {
            const isMe = msg.senderId === profile.uid;
            const isAi = msg.senderId === 'ai';
            const isPartner = !isMe && !isAi;

            return (
              <motion.div 
                key={msg.id} 
                layout
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className={`flex gap-3 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}
              >
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  isAi ? 'bg-indigo-100 text-indigo-600' : 
                  isMe ? 'bg-zinc-200 text-zinc-600' : 
                  'bg-emerald-100 text-emerald-600'
                }`}>
                  {isAi ? <Bot className="w-5 h-5" /> : <UserIcon className="w-5 h-5" />}
                </div>
                <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                  isAi ? 'bg-white border border-zinc-200 text-zinc-800' :
                  isMe ? 'bg-indigo-600 text-white' :
                  'bg-emerald-600 text-white'
                }`}>
                  <div className="text-xs opacity-70 mb-1">
                    {isAi ? 'AI Mediator' : isMe ? 'You' : 'Partner'} • {msg.createdAt?.toDate ? format(msg.createdAt.toDate(), 'h:mm a') : 'Now'}
                  </div>
                  <div className="prose prose-sm max-w-none prose-p:leading-relaxed prose-pre:bg-zinc-800 prose-pre:text-zinc-100">
                    <ReactMarkdown>{msg.text}</ReactMarkdown>
                  </div>
                </div>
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
                      transition={{
                        duration: 1,
                        repeat: Infinity,
                        delay: i * 0.2,
                        ease: "easeInOut",
                      }}
                    />
                  ))}
                </div>
                <span className="text-xs font-medium text-indigo-600 uppercase tracking-wider">AI Mediator</span>
              </div>
              <span className="text-sm text-zinc-500 italic">Synthesizing perspectives...</span>
            </div>
          </motion.div>
        )}
        </AnimatePresence>
        <div ref={messagesEndRef} />
      </div>

      {dispute.status === 'active' ? (
        <div className="py-4 bg-zinc-50 border-t border-zinc-200 sticky bottom-0">
          <form onSubmit={sendMessage} className="flex items-end gap-2">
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
              {isExtActive && (
                <button
                  type="button"
                  onClick={consultChatGPT}
                  disabled={isConsultingChatGPT}
                  className={`p-3 rounded-full shrink-0 transition-all ${
                    isConsultingChatGPT 
                    ? 'bg-emerald-100 text-emerald-600 animate-pulse' 
                    : 'bg-zinc-200 text-zinc-600 hover:bg-zinc-300'
                  }`}
                  title="Consult ChatGPT for deep context"
                >
                  {isConsultingChatGPT ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <Sparkles className="w-6 h-6" />
                  )}
                </button>
              )}
            </div>
            <div className="flex-1 relative">
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={isRecording ? 'Listening...' : 'Type your message...'}
                className="w-full px-4 py-3 bg-white border border-zinc-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none min-h-[52px] max-h-32"
                rows={1}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
              />
            </div>
            <button
              type="submit"
              disabled={!inputText.trim() || isAiTyping}
              className="p-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-full shrink-0 transition-colors"
            >
              <Send className="w-6 h-6" />
            </button>
          </form>
        </div>
      ) : (
        <div className="py-6 bg-zinc-50 border-t border-zinc-200 sticky bottom-0 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-green-100 text-green-700 rounded-full font-medium">
            <CheckCircle2 className="w-5 h-5" />
            This decision has been resolved.
          </div>
        </div>
      )}
    </div>
  );
}
