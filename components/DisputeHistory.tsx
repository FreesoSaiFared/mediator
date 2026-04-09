'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { DisputeHistory as IDisputeHistory, DisputeStage } from '@/types';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { X, Clock, ChevronRight, MessageSquare, Target, Handshake, CheckCircle2 } from 'lucide-react';

const STAGE_ICONS: Record<DisputeStage, any> = {
  discovery: MessageSquare,
  mapping: Target,
  negotiation: Handshake,
  resolution: CheckCircle2,
};

const STAGE_COLORS: Record<DisputeStage, string> = {
  discovery: 'text-blue-600 bg-blue-50 border-blue-100',
  mapping: 'text-purple-600 bg-purple-50 border-purple-100',
  negotiation: 'text-orange-600 bg-orange-50 border-orange-100',
  resolution: 'text-green-600 bg-green-50 border-green-100',
};

export default function DisputeHistory({ disputeId, onClose }: { disputeId: string; onClose: () => void }) {
  const [history, setHistory] = useState<IDisputeHistory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(
      collection(db, 'dispute_history'),
      where('disputeId', '==', disputeId),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const fetched = snap.docs.map(doc => doc.data() as IDisputeHistory);
      setHistory(fetched);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [disputeId]);

  return (
    <motion.div
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="fixed inset-y-0 right-0 w-full max-w-md bg-white shadow-2xl z-50 flex flex-col border-l border-zinc-200"
    >
      <div className="p-4 border-b border-zinc-200 flex items-center justify-between bg-zinc-50">
        <div className="flex items-center gap-2">
          <Clock className="w-5 h-5 text-zinc-500" />
          <h2 className="font-semibold text-zinc-900">Mediation History</h2>
        </div>
        <button
          onClick={onClose}
          className="p-2 hover:bg-zinc-200 rounded-full transition-colors text-zinc-500"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-full text-zinc-400 gap-2">
            <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm">Loading history...</p>
          </div>
        ) : history.length === 0 ? (
          <div className="text-center py-12 text-zinc-500">
            <Clock className="w-12 h-12 mx-auto mb-4 opacity-20" />
            <p>No history snapshots recorded yet.</p>
          </div>
        ) : (
          <div className="relative">
            {/* Timeline line */}
            <div className="absolute left-4 top-2 bottom-2 w-0.5 bg-zinc-100" />

            <div className="space-y-10">
              {history.map((snapshot, idx) => {
                const Icon = STAGE_ICONS[snapshot.stage] || Clock;
                const colors = STAGE_COLORS[snapshot.stage] || 'text-zinc-600 bg-zinc-50 border-zinc-100';

                return (
                  <motion.div
                    key={snapshot.id}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="relative pl-10"
                  >
                    {/* Timeline dot */}
                    <div className={`absolute left-0 top-1 w-8 h-8 rounded-full border-2 border-white shadow-sm flex items-center justify-center z-10 ${colors}`}>
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                          {snapshot.createdAt?.toDate ? format(snapshot.createdAt.toDate(), 'MMM d, h:mm a') : 'Just now'}
                        </span>
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${colors}`}>
                          {snapshot.stage}
                        </span>
                      </div>

                      <div className="bg-zinc-50 rounded-xl p-4 border border-zinc-100 hover:border-indigo-200 transition-colors group">
                        <h3 className="font-medium text-zinc-900 mb-2 group-hover:text-indigo-600 transition-colors">
                          {snapshot.title}
                        </h3>
                        
                        {snapshot.statusSummary && (
                          <p className="text-sm text-zinc-600 leading-relaxed mb-3 italic">
                            &quot;{snapshot.statusSummary}&quot;
                          </p>
                        )}

                        {snapshot.conflictPoints && snapshot.conflictPoints.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-tighter">Conflict Points</p>
                            <div className="flex flex-wrap gap-1">
                              {snapshot.conflictPoints.map((point, i) => (
                                <span key={i} className="text-[11px] bg-white border border-zinc-200 text-zinc-600 px-2 py-0.5 rounded-md">
                                  {point}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {snapshot.decision && (
                          <div className="mt-4 p-3 bg-green-50 border border-green-100 rounded-lg">
                            <p className="text-[10px] font-bold text-green-600 uppercase mb-1">Final Decision</p>
                            <p className="text-sm text-green-900 font-medium">{snapshot.decision}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
