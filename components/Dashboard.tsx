'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { User, Dispute } from '@/types';
import { format } from 'date-fns';
import { MessageSquare, Plus, CheckCircle2, GitCommit, Target, Handshake, Download } from 'lucide-react';
import DisputeChat from './DisputeChat';

export default function Dashboard({ profile }: { profile: User }) {
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [activeDispute, setActiveDispute] = useState<Dispute | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (!profile.coupleId) return;

    const q = query(
      collection(db, 'disputes'),
      where('coupleId', '==', profile.coupleId),
      orderBy('updatedAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const fetched = snap.docs.map(doc => doc.data() as Dispute);
      setDisputes(fetched);
    });

    return () => unsubscribe();
  }, [profile.coupleId]);

  const startDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !profile.coupleId) return;

    setIsCreating(true);
    try {
      const disputeRef = doc(collection(db, 'disputes'));
      const newDispute: Dispute = {
        id: disputeRef.id,
        coupleId: profile.coupleId,
        title: newTitle.trim(),
        status: 'active',
        stage: 'discovery',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(disputeRef, newDispute);
      setNewTitle('');
      setActiveDispute(newDispute);
    } catch (err) {
      console.error('Error creating dispute:', err);
    }
    setIsCreating(false);
  };

  if (activeDispute) {
    return <DisputeChat key={activeDispute.id} dispute={activeDispute} profile={profile} onBack={() => setActiveDispute(null)} />;
  }

  const activeDisputes = disputes.filter(d => d.status === 'active');
  const resolvedDisputes = disputes.filter(d => d.status === 'resolved');

  return (
    <div className="space-y-8 overflow-y-auto h-full pb-8">
      <div className="bg-indigo-50 border border-indigo-100 p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-indigo-900 flex items-center gap-2">
            <Download className="w-4 h-4" />
            Android Edge Extension Setup
          </h3>
          <p className="text-xs text-indigo-700 mt-1">
            To run AI Mediator on Android Edge and interact with ChatGPT in another tab, install the ScriptCat extension, then install our userscript.
          </p>
        </div>
        <a
          href="/ai-mediator.user.js"
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg transition-colors"
        >
          Install Userscript
        </a>
      </div>

      <div className="bg-white p-6 rounded-2xl shadow-sm border border-zinc-200 shrink-0">
        <h2 className="text-xl font-semibold text-zinc-900 mb-4">Start a Mediation</h2>
        <form onSubmit={startDispute} className="flex gap-3">
          <input
            type="text"
            placeholder="What needs deciding? (e.g., Where to go for dinner)"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="flex-1 px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={isCreating || !newTitle.trim()}
            className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            <span className="hidden sm:inline">Start</span>
          </button>
        </form>
      </div>

      {activeDisputes.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-zinc-900 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-amber-500" />
            Active Mediations
          </h3>
          <div className="grid gap-4">
            {activeDisputes.map((dispute) => (
              <button
                key={dispute.id}
                onClick={() => setActiveDispute(dispute)}
                className="w-full text-left bg-white p-5 rounded-2xl shadow-sm border border-zinc-200 hover:border-indigo-300 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1 flex-1">
                  <h4 className="font-medium text-zinc-900">{dispute.title}</h4>
                  <p className="text-sm text-zinc-500">
                    Started {dispute.createdAt?.toDate ? format(dispute.createdAt.toDate(), 'MMM d, yyyy') : 'Just now'}
                  </p>
                  {dispute.statusSummary && (
                    <p className="text-sm text-zinc-600 mt-2 italic line-clamp-2">
                      &quot;{dispute.statusSummary}&quot;
                    </p>
                  )}
                </div>
                <span className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-amber-600 bg-amber-50 px-3 py-1.5 rounded-full border border-amber-100">
                  {dispute.stage || 'active'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
        <h3 className="text-lg font-medium text-zinc-900 flex items-center gap-2">
          <GitCommit className="w-5 h-5 text-indigo-500" />
          Semantic Dispute Ledger
        </h3>
        <p className="text-sm text-zinc-500 mb-4">
          A clean, searchable record of your resolved conflicts and agreements.
        </p>

        {resolvedDisputes.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-zinc-200 border-dashed">
            <CheckCircle2 className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
            <p className="text-zinc-500">No resolved disputes yet.</p>
          </div>
        ) : (
          <div className="relative">
            {/* Timeline Line */}
            <div className="absolute left-[19px] top-4 bottom-4 w-0.5 bg-zinc-200" />

            <div className="space-y-6">
              {resolvedDisputes.map((dispute) => (
                <div key={dispute.id} className="relative pl-12">
                  {/* Timeline Dot */}
                  <div className="absolute left-0 top-4 w-10 h-10 rounded-full bg-indigo-50 border-4 border-white shadow-sm flex items-center justify-center z-10">
                    <CheckCircle2 className="w-5 h-5 text-indigo-600" />
                  </div>

                  <div className="bg-white p-5 rounded-2xl shadow-sm border border-zinc-200 hover:border-indigo-200 transition-colors">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div>
                        <h4 className="font-semibold text-zinc-900 text-lg">{dispute.title}</h4>
                        <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider mt-1">
                          Resolved {dispute.updatedAt?.toDate ? format(dispute.updatedAt.toDate(), 'MMM d, yyyy') : 'Recently'}
                        </p>
                      </div>
                      <button 
                        onClick={() => setActiveDispute(dispute)}
                        className="text-xs font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-full transition-colors"
                      >
                        View Log
                      </button>
                    </div>

                    {dispute.conflictPoints && dispute.conflictPoints.length > 0 && (
                      <div className="mb-4">
                        <h5 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                          <Target className="w-3.5 h-3.5" /> Core Friction Points
                        </h5>
                        <ul className="flex flex-wrap gap-2">
                          {dispute.conflictPoints.map((point, i) => (
                            <li key={i} className="text-xs bg-zinc-100 text-zinc-700 px-2.5 py-1 rounded-md border border-zinc-200">
                              {point}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {dispute.decision && (
                      <div className="bg-green-50 border border-green-100 rounded-xl p-4">
                        <h5 className="text-xs font-bold text-green-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                          <Handshake className="w-3.5 h-3.5" /> Final Agreement
                        </h5>
                        <p className="text-sm text-green-900 leading-relaxed font-medium">
                          {dispute.decision.replace('FINAL DECISION:', '').trim()}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
