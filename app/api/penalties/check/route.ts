import { NextRequest, NextResponse } from 'next/server';
import * as admin from 'firebase-admin';
import { adminDb } from '@/lib/firebase-admin';

export async function POST(req: NextRequest) {
  try {
    const { coupleId } = await req.json();

    if (!coupleId) {
      return NextResponse.json({ error: 'Missing coupleId' }, { status: 400 });
    }

    const now = admin.firestore.Timestamp.now();
    
    // Find active commitments with past appointment dates that haven't been resolved
    const commitmentsSnap = await adminDb.collection('commitments')
      .where('coupleId', '==', coupleId)
      .where('status', '==', 'active')
      .where('appointmentDate', '<', now)
      .get();

    if (commitmentsSnap.empty) {
      return NextResponse.json({ success: true, penaltiesApplied: 0 });
    }

    const batch = adminDb.batch();
    let penaltiesApplied = 0;

    for (const doc of commitmentsSnap.docs) {
      const commitment = doc.data();
      
      if (!commitment.penaltyApplied) {
        // Apply penalty to both or just the one who failed? 
        // For now, let's reduce trust score for the couple's context or specific users if we knew who failed.
        // The user said "Vanessa will agree to anything... but then when the time comes she really did not want to do it."
        // So we should probably track who was supposed to do what.
        
        // Mark as missed
        batch.set(doc.ref, {
          status: 'missed',
          stage: 'repair',
          penaltyApplied: true,
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        // Find users in the couple
        const coupleDoc = await adminDb.collection('couples').doc(coupleId).get();
        const couple = coupleDoc.data();
        
        if (couple) {
          const users = [couple.user1Id, couple.user2Id].filter(Boolean);
          for (const uid of users) {
            const userRef = adminDb.collection('users').doc(uid);
            batch.set(userRef, {
              trustScore: admin.firestore.FieldValue.increment(-10),
              penaltyPoints: admin.firestore.FieldValue.increment(1)
            }, { merge: true });
          }
        }

        // Add a system message about the failure
        const msgRef = adminDb.collection('commitment_events').doc();
        batch.set(msgRef, {
          id: msgRef.id,
          commitmentId: doc.id,
          actorId: 'ai',
          type: 'marked_missed',
          text: "⚠️ COMMITMENT MISSED: The appointment time has passed without verification. Trust scores have been reduced. This failure has been recorded in your permanent history. Please initiate a repair plan.",
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        });

        penaltiesApplied++;
      }
    }

    await batch.commit();

    return NextResponse.json({ success: true, penaltiesApplied });

  } catch (error: any) {
    console.error('Penalty Check Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
