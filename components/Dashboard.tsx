'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { User, Commitment } from '@/types';
import { format } from 'date-fns';
import { MessageSquare, Plus, CheckCircle2, GitCommit, Target, Handshake, Download, ShieldCheck, AlertTriangle, Calendar, Camera, ShieldAlert } from 'lucide-react';
import CommitmentDetail from './CommitmentDetail';

export default function Dashboard({ profile }: { profile: User }) {
  const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [activeCommitment, setActiveCommitment] = useState<Commitment | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (!profile.coupleId) return;

    const q = query(
      collection(db, 'commitments'),
      where('coupleId', '==', profile.coupleId),
      orderBy('updatedAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const fetched = snap.docs.map(doc => doc.data() as Commitment);
      setCommitments(fetched);
    });

    return () => unsubscribe();
  }, [profile.coupleId]);

  const startCommitment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !profile.coupleId) return;

    setIsCreating(true);
    try {
      const commitmentRef = doc(collection(db, 'commitments'));
      const newCommitment: Commitment = {
        id: commitmentRef.id,
        coupleId: profile.coupleId,
        createdBy: profile.uid,
        title: newTitle.trim(),
        status: 'draft',
        stage: 'proposal',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(commitmentRef, newCommitment);
      setNewTitle('');
      setActiveCommitment(newCommitment);
    } catch (err) {
      console.error('Error creating commitment:', err);
    }
    setIsCreating(false);
  };

  if (activeCommitment) {
    return <CommitmentDetail key={activeCommitment.id} commitment={activeCommitment} profile={profile} onBack={() => setActiveCommitment(null)} />;
  }

  const activeCommitments = commitments.filter(c => ['active', 'pending_confirmation'].includes(c.status));
  const completedCommitments = commitments.filter(c => c.status === 'completed');
  const repairPlans = commitments.filter(c => ['missed', 'withdrawn_late', 'repair_pending'].includes(c.status));

  return (
    <div className="space-y-8 overflow-y-auto h-full pb-8">
      {/* Create Commitment */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-zinc-200 shrink-0">
        <h2 className="text-xl font-semibold text-zinc-900 mb-4">New Commitment</h2>
        <form onSubmit={startCommitment} className="flex gap-3">
          <input
            type="text"
            placeholder="What needs deciding? (e.g., Social event on Friday)"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="flex-1 px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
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

      {/* Active Commitments */}
      {activeCommitments.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-zinc-900 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-500" />
            Active Commitments
          </h3>
          <div className="grid gap-4">
            {activeCommitments.map((commitment) => (
              <button
                key={commitment.id}
                onClick={() => setActiveCommitment(commitment)}
                className="w-full text-left bg-white p-5 rounded-2xl shadow-sm border border-zinc-200 hover:border-indigo-300 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1 flex-1">
                  <h4 className="font-medium text-zinc-900">{commitment.title}</h4>
                  <p className="text-sm text-zinc-500">
                    {commitment.proposedTime?.toDate ? format(commitment.proposedTime.toDate(), 'MMM d, h:mm a') : 'Time TBD'}
                  </p>
                </div>
                <span className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-amber-600 bg-amber-50 px-3 py-1.5 rounded-full border border-amber-100">
                  {commitment.stage || 'active'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Repair Plans */}
      {repairPlans.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-zinc-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-500" />
            Repair Plans
          </h3>
          <div className="grid gap-4">
            {repairPlans.map((commitment) => (
              <button
                key={commitment.id}
                onClick={() => setActiveCommitment(commitment)}
                className="w-full text-left bg-white p-5 rounded-2xl shadow-sm border border-red-200 hover:border-red-300 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1 flex-1">
                  <h4 className="font-medium text-zinc-900">{commitment.title}</h4>
                  <p className="text-sm text-red-600 font-medium">Needs Repair</p>
                </div>
                <span className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-red-600 bg-red-50 px-3 py-1.5 rounded-full border border-red-100">
                  {commitment.status}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Completed Commitments */}
      <div className="space-y-4">
        <h3 className="text-lg font-medium text-zinc-900 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          Completed Commitments
        </h3>
        {completedCommitments.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-zinc-200 border-dashed">
            <p className="text-zinc-500">No completed commitments yet.</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {completedCommitments.map((commitment) => (
              <div key={commitment.id} className="bg-white p-5 rounded-2xl shadow-sm border border-zinc-200">
                <h4 className="font-semibold text-zinc-900">{commitment.title}</h4>
                <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider mt-1">
                  Completed {commitment.updatedAt?.toDate ? format(commitment.updatedAt.toDate(), 'MMM d, yyyy') : 'Recently'}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
