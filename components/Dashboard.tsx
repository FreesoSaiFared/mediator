'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { User, Dispute } from '@/types';
import { format } from 'date-fns';
import { MessageSquare, Plus, CheckCircle2 } from 'lucide-react';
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

  return (
    <div className="space-y-8 overflow-y-auto h-full pb-8">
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

      <div className="space-y-4">
        <h3 className="text-lg font-medium text-zinc-900">Past & Active Decisions</h3>
        {disputes.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-zinc-200 border-dashed">
            <MessageSquare className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
            <p className="text-zinc-500">No decisions yet. Start one above!</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {disputes.map((dispute) => (
              <button
                key={dispute.id}
                onClick={() => setActiveDispute(dispute)}
                className="w-full text-left bg-white p-5 rounded-2xl shadow-sm border border-zinc-200 hover:border-indigo-300 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1 flex-1">
                  <h4 className="font-medium text-zinc-900">{dispute.title}</h4>
                  <p className="text-sm text-zinc-500">
                    {dispute.createdAt?.toDate ? format(dispute.createdAt.toDate(), 'MMM d, yyyy') : 'Just now'}
                  </p>
                </div>
                {dispute.status === 'resolved' ? (
                  <span className="flex items-center gap-1 text-sm font-medium text-green-600 bg-green-50 px-3 py-1 rounded-full">
                    <CheckCircle2 className="w-4 h-4" />
                    Resolved
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-sm font-medium text-amber-600 bg-amber-50 px-3 py-1 rounded-full">
                    <MessageSquare className="w-4 h-4" />
                    Active
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
