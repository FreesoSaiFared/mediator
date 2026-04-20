import { useState, useEffect, useCallback } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { User, Commitment, CommitmentEvent, MediationDraft } from '@/types';

export function useCommitmentChat(commitment: Commitment, profile: User) {
  const [events, setEvents] = useState<CommitmentEvent[]>([]);
  const [drafts, setDrafts] = useState<MediationDraft[]>([]);
  const [partnerProfile, setPartnerProfile] = useState<User | null>(null);
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAiTyping, setIsAiTyping] = useState(false);

  const [couple, setCouple] = useState<any>(null);

  // 1. Fetch Partner Profile
  useEffect(() => {
    const fetchPartner = async () => {
      if (!commitment.coupleId) return;
      const coupleDoc = await getDoc(doc(db, 'couples', commitment.coupleId));
      if (coupleDoc.exists()) {
        const data = coupleDoc.data();
        setCouple(data);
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
    fetchPartner();
  }, [commitment.coupleId, profile.uid]);

  // 2. Listen to Events
  useEffect(() => {
    const q = query(
      collection(db, 'commitment_events'),
      where('commitmentId', '==', commitment.id),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const fetched = snap.docs.map(doc => doc.data() as CommitmentEvent);
      setEvents(fetched);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [commitment.id]);

  // 3. Listen to Mediation Drafts (Pending for me)
  useEffect(() => {
    const q = query(
      collection(db, 'mediation_drafts'),
      where('commitmentId', '==', commitment.id),
      where('senderId', '==', profile.uid),
      where('status', '==', 'pending'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const fetched = snap.docs.map(doc => doc.data() as MediationDraft);
      setDrafts(fetched);
    });

    return () => unsubscribe();
  }, [commitment.id, profile.uid]);

  // 4. Send Message Logic
  const sendMessage = useCallback(async (text: string) => {
    if (!partnerId) return;
    setIsAiTyping(true);
    try {
      const res = await fetch('/api/mediate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commitmentId: commitment.id,
          senderId: profile.uid,
          text,
          partnerId
        })
      });
      if (!res.ok) throw new Error('Failed to mediate');
    } catch (err) {
      console.error('Send Message Error:', err);
    } finally {
      setIsAiTyping(false);
    }
  }, [commitment.id, profile.uid, partnerId]);

  // 5. Approve Draft Logic
  const approveDraft = useCallback(async (draftId: string, editedMessage?: string) => {
    try {
      const res = await fetch('/api/mediate/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draftId, editedMessage })
      });
      if (!res.ok) throw new Error('Failed to approve draft');
    } catch (err) {
      console.error('Approve Draft Error:', err);
    }
  }, []);

  return {
    events,
    drafts,
    partnerProfile,
    couple,
    loading,
    isAiTyping,
    sendMessage,
    approveDraft
  };
}
