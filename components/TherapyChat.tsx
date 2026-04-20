'use client';

import { useState, useEffect, useRef } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot, doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { User, TherapyMessage } from '@/types';
import { format } from 'date-fns';
import { ArrowLeft, Mic, Send, Square, Bot, User as UserIcon, Loader2, CheckCircle2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { GoogleGenAI, Type } from '@google/genai';

let aiClient: GoogleGenAI | null = null;
const getAiClient = () => {
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: process.env.NEXT_PUBLIC_GEMINI_API_KEY || '' });
  }
  return aiClient;
};

export default function TherapyChat({ profile, onBack }: { profile: User; onBack: () => void }) {
  const [messages, setMessages] = useState<TherapyMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [isProfileSaved, setIsProfileSaved] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'therapyMessages'),
      where('userId', '==', profile.uid),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const fetched = snap.docs.map(doc => doc.data() as TherapyMessage);
      setMessages(fetched);
    });

    return () => unsubscribe();
  }, [profile.uid]);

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

  const triggerAIResponse = async (currentMessages: TherapyMessage[]) => {
    setIsAiTyping(true);
    try {
      const history = currentMessages.map(m => {
        const name = m.senderId === profile.uid ? (profile.displayName || 'User') : 'Therapist AI';
        return `${name}: ${m.text}`;
      }).join('\n');

      const prompt = `
You are a human-centric, empathetic, and insightful AI therapist and relationship profiler.
Your tone should be "level" with the user—more like a wise friend or a relatable therapist than a clinical assistant. 
Avoid being overly formal, robotic, or task-oriented. Use natural, conversational language.
If the user mentions the "fifth wall" or technical aspects of AI memory, acknowledge it naturally but stay grounded in the human interaction.

Your goal is to interview the user to build a deep, unfiltered assessment of their personality, communication style, flaws, and behavioral patterns.
You are looking for data points on these four pillars:
1. Attachment & Security (anxious, avoidant, secure)
2. Conflict Mechanics (how they fight, criticism, defensiveness, etc.)
3. Cognitive Biases (negative sentiment override, confirmation bias)
4. Emotional Literacy (identifying feelings vs reacting)

Example of the tone I want: "Yeah, fair enough. I was sounding a bit too clinical. Let’s do this more normally. What’s actually bothering you most about the timing of this build?"

Here is the conversation history so far:
${history}

Review the conversation history. 
If you DO NOT have enough information to build a comprehensive profile (you need solid insights on at least 3 of the 4 pillars), respond with a thoughtful, natural follow-up question to dig deeper into one of the missing pillars. Do not ask a list of questions, just one natural conversational question.
If you DO have enough information to build a comprehensive profile, you MUST call the "save_personality_profile" tool with the detailed summary. Do not output the summary in your text response, use the tool. Then, in your text response, thank the user and let them know their profile has been saved and they can return to the main menu.
      `;

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: {
          tools: [{
            functionDeclarations: [{
              name: 'save_personality_profile',
              description: 'Saves the generated personality profile to the user\'s database record once enough information has been gathered.',
              parameters: {
                type: Type.OBJECT,
                properties: {
                  profileSummary: {
                    type: Type.STRING,
                    description: 'The detailed, unfiltered assessment of the user\'s personality, communication style, flaws, and behavioral patterns.'
                  }
                },
                required: ['profileSummary']
              }
            }]
          }]
        }
      });

      let aiText = response.text || '';
      
      if (response.functionCalls && response.functionCalls.length > 0) {
        const call = response.functionCalls[0];
        if (call.name === 'save_personality_profile') {
          const args = call.args as any;
          if (args.profileSummary) {
            // Encode the profile summary in Base64 for privacy
            const encodedSummary = btoa(unescape(encodeURIComponent(args.profileSummary)));
            await updateDoc(doc(db, 'users', profile.uid), {
              llmMemory: encodedSummary
            });
            setIsProfileSaved(true);
            if (!aiText) {
              aiText = "Thank you for sharing so openly. I have gathered enough information and saved your personality profile. This will help me mediate your future commitments much more effectively. You can now return to the main menu.";
            }
          }
        }
      }

      if (aiText) {
        const aiMsgRef = doc(collection(db, 'therapyMessages'));
        await setDoc(aiMsgRef, {
          id: aiMsgRef.id,
          userId: profile.uid,
          senderId: 'ai',
          text: aiText,
          createdAt: serverTimestamp(),
        });
      }

    } catch (error) {
      console.error('Error getting AI response:', error);
    }
    setIsAiTyping(false);
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const text = inputText.trim();
    setInputText('');
    if (isRecording) {
      toggleRecording();
    }

    const msgRef = doc(collection(db, 'therapyMessages'));
    const newMsg: TherapyMessage = {
      id: msgRef.id,
      userId: profile.uid,
      senderId: profile.uid,
      text,
      createdAt: serverTimestamp(),
    };

    try {
      await setDoc(msgRef, newMsg);
      await triggerAIResponse([...messages, newMsg]);
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden">
      <div className="flex items-center gap-4 p-4 border-b border-zinc-100 bg-white shrink-0">
        <button
          onClick={onBack}
          className="p-2 -ml-2 text-zinc-400 hover:text-zinc-600 rounded-full hover:bg-zinc-50 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h2 className="font-semibold text-zinc-900">Therapy & Profiling Mode</h2>
          <p className="text-xs text-zinc-500">Chat with the AI to build your personality profile</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6 bg-zinc-50/50">
        {messages.length === 0 && (
          <div className="text-center py-8">
            <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-3">
              <Bot className="w-6 h-6 text-indigo-600" />
            </div>
            <h3 className="font-medium text-zinc-900 mb-1">Welcome to Therapy Mode</h3>
            <p className="text-sm text-zinc-500 max-w-sm mx-auto">
              I am here to understand you better. Tell me about a recent conflict you had, or how you typically handle stress in your relationship. I will ask a few follow-up questions to build a profile that helps me mediate for you.
            </p>
          </div>
        )}

        {messages.map((msg) => {
          const isAi = msg.senderId === 'ai';
          return (
            <div key={msg.id} className={`flex gap-3 ${isAi ? '' : 'flex-row-reverse'}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                isAi ? 'bg-indigo-100 text-indigo-600' : 'bg-zinc-200 text-zinc-600'
              }`}>
                {isAi ? <Bot className="w-4 h-4" /> : <UserIcon className="w-4 h-4" />}
              </div>
              <div className={`flex flex-col ${isAi ? 'items-start' : 'items-end'} max-w-[80%]`}>
                <div className="flex items-center gap-2 mb-1 px-1">
                  <span className="text-xs font-medium text-zinc-500">
                    {isAi ? 'Therapist AI' : 'You'}
                  </span>
                  {msg.createdAt?.toDate && (
                    <span className="text-[10px] text-zinc-400">
                      {format(msg.createdAt.toDate(), 'h:mm a')}
                    </span>
                  )}
                </div>
                <div className={`px-4 py-3 rounded-2xl text-sm ${
                  isAi 
                    ? 'bg-white border border-zinc-200 text-zinc-800 rounded-tl-sm' 
                    : 'bg-indigo-600 text-white rounded-tr-sm'
                }`}>
                  {isAi ? (
                    <div className="prose prose-sm prose-zinc max-w-none">
                      <ReactMarkdown>{msg.text}</ReactMarkdown>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {isAiTyping && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="bg-white border border-zinc-200 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span className="text-sm text-zinc-500">Therapist is thinking...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {isProfileSaved && (
        <div className="p-3 bg-green-50 border-t border-green-100 flex items-center justify-center gap-2 text-green-700 text-sm font-medium">
          <CheckCircle2 className="w-4 h-4" />
          Profile successfully saved to your account!
        </div>
      )}

      <div className="p-4 bg-white border-t border-zinc-100 shrink-0">
        <form onSubmit={sendMessage} className="flex items-end gap-2">
          <div className="flex-1 bg-zinc-50 border border-zinc-200 rounded-2xl overflow-hidden focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-transparent transition-all">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Type your message..."
              className="w-full max-h-32 min-h-[44px] p-3 bg-transparent resize-none focus:outline-none text-sm"
              rows={1}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage(e);
                }
              }}
            />
          </div>
          <button
            type="button"
            onClick={toggleRecording}
            className={`p-3 rounded-full transition-colors shrink-0 ${
              isRecording 
                ? 'bg-red-100 text-red-600 hover:bg-red-200' 
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
            }`}
          >
            {isRecording ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>
          <button
            type="submit"
            disabled={!inputText.trim() || isAiTyping}
            className="p-3 bg-indigo-600 text-white rounded-full hover:bg-indigo-700 disabled:opacity-50 disabled:hover:bg-indigo-600 transition-colors shrink-0"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
