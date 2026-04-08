'use client';

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, doc, setDoc, getDocs, query, where, updateDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { User } from '@/types';
import { Loader2, Link as LinkIcon, Copy, Check } from 'lucide-react';

export default function LinkCouple({ profile }: { profile: User }) {
  const [code, setCode] = useState('');
  const [myCode, setMyCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Check if I already have a pending couple
    const checkPending = async () => {
      const q = query(collection(db, 'couples'), where('user1Id', '==', profile.uid));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const coupleDoc = snap.docs[0];
        setMyCode(coupleDoc.data().code);
        
        // Listen for partner joining
        const unsubscribe = onSnapshot(doc(db, 'couples', coupleDoc.id), async (docSnap) => {
          const data = docSnap.data();
          if (data && data.user2Id) {
            // Partner joined! Update my own profile
            await updateDoc(doc(db, 'users', profile.uid), {
              coupleId: coupleDoc.id,
            });
          }
        });
        return () => unsubscribe();
      }
    };
    checkPending();
  }, [profile.uid]);

  const generateCode = async () => {
    setLoading(true);
    try {
      const newCode = Math.floor(100000 + Math.random() * 900000).toString();
      const coupleRef = doc(collection(db, 'couples'));
      await setDoc(coupleRef, {
        id: coupleRef.id,
        user1Id: profile.uid,
        code: newCode,
        createdAt: serverTimestamp(),
      });
      setMyCode(newCode);
      
      // Listen for partner joining
      onSnapshot(doc(db, 'couples', coupleRef.id), async (docSnap) => {
        const data = docSnap.data();
        if (data && data.user2Id) {
          // Partner joined! Update my own profile
          await updateDoc(doc(db, 'users', profile.uid), {
            coupleId: coupleRef.id,
          });
        }
      });
    } catch (err) {
      setError('Failed to generate code.');
    }
    setLoading(false);
  };

  const joinCouple = async () => {
    if (code.length !== 6) {
      setError('Code must be 6 digits.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const q = query(collection(db, 'couples'), where('code', '==', code));
      const snap = await getDocs(q);
      if (snap.empty) {
        setError('Invalid code.');
        setLoading(false);
        return;
      }
      
      const coupleDoc = snap.docs[0];
      const coupleData = coupleDoc.data();
      
      if (coupleData.user1Id === profile.uid) {
        setError('You cannot join your own code.');
        setLoading(false);
        return;
      }

      if (coupleData.user2Id) {
        setError('This code has already been used.');
        setLoading(false);
        return;
      }

      // Update couple doc
      await updateDoc(coupleDoc.ref, {
        user2Id: profile.uid,
      });

      // Update my own user doc
      await updateDoc(doc(db, 'users', profile.uid), {
        coupleId: coupleData.id,
      });

    } catch (err) {
      console.error(err);
      setError('Failed to join couple.');
    }
    setLoading(false);
  };

  const copyCode = () => {
    if (myCode) {
      navigator.clipboard.writeText(myCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-8 mt-12">
      <div className="text-center space-y-2">
        <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <LinkIcon className="w-8 h-8 text-indigo-600" />
        </div>
        <h2 className="text-2xl font-semibold text-zinc-900">Link with Partner</h2>
        <p className="text-zinc-500">Connect your accounts to start mediating decisions together.</p>
      </div>

      <div className="bg-white p-6 rounded-2xl shadow-sm border border-zinc-200 space-y-6">
        <div className="space-y-4">
          <h3 className="font-medium text-zinc-900">Enter Partner&apos;s Code</h3>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="flex-1 px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-lg tracking-widest text-center"
            />
            <button
              onClick={joinCouple}
              disabled={loading || code.length !== 6}
              className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-medium transition-colors"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Join'}
            </button>
          </div>
          {error && <p className="text-red-500 text-sm">{error}</p>}
        </div>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-zinc-200"></div>
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="px-2 bg-white text-zinc-500">OR</span>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="font-medium text-zinc-900">Share Your Code</h3>
          {!myCode ? (
            <button
              onClick={generateCode}
              disabled={loading}
              className="w-full py-3 px-4 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 rounded-xl font-medium transition-colors"
            >
              Generate Code
            </button>
          ) : (
            <div className="flex items-center justify-between p-4 bg-zinc-50 border border-zinc-200 rounded-xl">
              <span className="text-2xl font-mono tracking-widest text-zinc-900">{myCode}</span>
              <button
                onClick={copyCode}
                className="p-2 text-zinc-500 hover:text-zinc-900 bg-white rounded-lg shadow-sm border border-zinc-200"
              >
                {copied ? <Check className="w-5 h-5 text-green-500" /> : <Copy className="w-5 h-5" />}
              </button>
            </div>
          )}
          {myCode && (
            <p className="text-sm text-zinc-500 text-center">
              Waiting for partner to join...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
