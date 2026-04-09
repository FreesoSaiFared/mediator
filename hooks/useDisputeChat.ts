import { useState, useEffect, useCallback } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { User, Dispute, Message, MediationDraft } from '@/types';

export function useDisputeChat(dispute: Dispute, profile: User) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [drafts, setDrafts] = useState<MediationDraft[]>([]);
  const [partnerProfile, setPartnerProfile] = useState<User | null>(null);
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAiTyping, setIsAiTyping] = useState(false);

  // 1. Fetch Partner Profile
  useEffect(() => {
    const fetchPartner = async () => {
      if (!dispute.coupleId) return;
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
    fetchPartner();
  }, [dispute.coupleId, profile.uid]);

  // 2. Listen to Messages (Air-Gapped)
  useEffect(() => {
    const q = query(
      collection(db, 'messages'),
      where('disputeId', '==', dispute.id),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const fetched = snap.docs.map(doc => doc.data() as Message);
      // Filter messages: only mine, AI's for me, or AI's for partner (if I'm the AI, but here we are users)
      // Actually, the proxy logic says: User A sends to AI, AI sends to User B.
      // So User A sees: Their messages, AI acknowledgments for them.
      // User B sees: AI translated messages for them.
      const filtered = fetched.filter(msg => {
        if (msg.senderId === profile.uid) return true;
        if (msg.senderId === 'ai' && msg.intendedFor === profile.uid) return true;
        return false;
      });
      setMessages(filtered);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [dispute.id, profile.uid]);

  // 3. Listen to Mediation Drafts (Pending for me)
  useEffect(() => {
    const q = query(
      collection(db, 'mediation_drafts'),
      where('disputeId', '==', dispute.id),
      where('senderId', '==', profile.uid),
      where('status', '==', 'pending'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const fetched = snap.docs.map(doc => doc.data() as MediationDraft);
      setDrafts(fetched);
    });

    return () => unsubscribe();
  }, [dispute.id, profile.uid]);

  // 4. Send Message Logic
  const sendMessage = useCallback(async (text: string) => {
    if (!partnerId) return;
    setIsAiTyping(true);
    try {
      const res = await fetch('/api/mediate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          disputeId: dispute.id,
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
  }, [dispute.id, profile.uid, partnerId]);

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
    messages,
    drafts,
    partnerProfile,
    loading,
    isAiTyping,
    sendMessage,
    approveDraft
  };
}
