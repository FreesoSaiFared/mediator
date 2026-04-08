'use client';

import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { loginWithGoogle, logout } from '@/lib/firebase';
import LinkCouple from '@/components/LinkCouple';
import Dashboard from '@/components/Dashboard';
import AboutMyself from '@/components/AboutMyself';
import UserMenu from '@/components/UserMenu';
import TherapyChat from '@/components/TherapyChat';
import ChatGPTHistory from '@/components/ChatGPTHistory';
import ChatGPTStatus from '@/components/ChatGPTStatus';
import { Loader2, X } from 'lucide-react';
import Image from 'next/image';

export default function Home() {
  const { user, profile, loading } = useAuth();
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isReconnectOpen, setIsReconnectOpen] = useState(false);
  const [view, setView] = useState<'dashboard' | 'therapy' | 'chatgpt-history'>('dashboard');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-500" />
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-50 p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center space-y-6">
          <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">⚖️</span>
          </div>
          <h1 className="text-3xl font-bold text-zinc-900 tracking-tight">AI Mediator</h1>
          <p className="text-zinc-500">
            Settle difficult decisions with your partner using an impartial, context-aware AI.
          </p>
          <button
            onClick={loginWithGoogle}
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium transition-colors"
          >
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-dvh bg-zinc-50 flex flex-col">
      <header className="bg-white border-b border-zinc-200 px-4 py-3 flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-2">
          <span className="text-xl">⚖️</span>
          <h1 className="font-semibold text-zinc-900">AI Mediator</h1>
        </div>
        <div className="flex items-center gap-3">
          <ChatGPTStatus onOpenHistory={() => setView('chatgpt-history')} />
          <UserMenu 
            profile={profile} 
            onOpenAbout={() => setIsAboutOpen(true)} 
            onOpenReconnect={() => setIsReconnectOpen(true)} 
          />
          <div className="w-8 h-8 rounded-full bg-zinc-200 overflow-hidden relative">
            {profile.photoURL ? (
              <Image 
                src={profile.photoURL} 
                alt="Profile" 
                fill 
                className="object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-zinc-500 font-medium">
                {profile.displayName?.charAt(0) || '?'}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto p-4 md:p-6 flex flex-col overflow-hidden">
        {!profile.coupleId ? (
          <LinkCouple profile={profile} />
        ) : view === 'therapy' ? (
          <TherapyChat profile={profile} onBack={() => setView('dashboard')} />
        ) : view === 'chatgpt-history' ? (
          <ChatGPTHistory profile={profile} onBack={() => setView('dashboard')} />
        ) : (
          <Dashboard profile={profile} />
        )}
      </main>

      {/* Modals */}
      <AboutMyself 
        profile={profile} 
        isOpen={isAboutOpen} 
        onClose={() => setIsAboutOpen(false)} 
        onStartTherapy={() => {
          setView('therapy');
          setIsAboutOpen(false);
        }}
      />

      {isReconnectOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-4 border-b border-zinc-100">
              <h2 className="text-lg font-semibold text-zinc-900">Reconnect with Partner</h2>
              <button
                onClick={() => setIsReconnectOpen(false)}
                className="p-2 text-zinc-400 hover:text-zinc-600 rounded-full hover:bg-zinc-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto">
              <LinkCouple profile={profile} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
