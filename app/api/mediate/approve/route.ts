import { NextRequest, NextResponse } from 'next/server';
import * as admin from 'firebase-admin';
import { adminDb } from '@/lib/firebase-admin';
import { MediationDraft, Commitment } from '@/types';

export async function POST(req: NextRequest) {
  try {
    const { draftId, editedMessage } = await req.json();

    if (!draftId) {
      return NextResponse.json({ error: 'Missing draftId' }, { status: 400 });
    }

    const draftDoc = await adminDb.collection('mediation_drafts').doc(draftId).get();
    if (!draftDoc.exists) {
      return NextResponse.json({ error: 'Draft not found' }, { status: 404 });
    }

    const draft = draftDoc.data() as MediationDraft;
    if (draft.status !== 'pending') {
      return NextResponse.json({ error: 'Draft already processed' }, { status: 400 });
    }

    const commitmentDoc = await adminDb.collection('commitments').doc(draft.commitmentId).get();
    const commitment = commitmentDoc.data() as Commitment;

    // Determine partnerId
    const coupleDoc = await adminDb.collection('couples').doc(commitment.coupleId).get();
    const coupleData = coupleDoc.data();
    const partnerId = coupleData?.user1Id === draft.senderId ? coupleData?.user2Id : coupleData?.user1Id;

    const batch = adminDb.batch();

    // 1. Save Translated Message for Partner
    const partnerMsgRef = adminDb.collection('commitment_events').doc();
    batch.set(partnerMsgRef, {
      id: partnerMsgRef.id,
      commitmentId: draft.commitmentId,
      actorId: 'ai',
      type: 'clarified',
      text: editedMessage || draft.messageForPartner,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    // 2. Update Commitment
    const isFinal = (editedMessage || draft.messageForPartner).includes('FINAL DECISION:');
    const commitmentUpdate: any = { updatedAt: admin.firestore.FieldValue.serverTimestamp() };
    
    if (isFinal) {
      commitmentUpdate.status = 'completed';
    }
    if (draft.newTitle) commitmentUpdate.title = draft.newTitle;
    if (draft.newStage) commitmentUpdate.stage = draft.newStage;

    batch.update(adminDb.collection('commitments').doc(draft.commitmentId), commitmentUpdate);

    // 3. Save History Snapshot
    const historyRef = adminDb.collection('commitment_history').doc();
    batch.set(historyRef, {
      id: historyRef.id,
      commitmentId: draft.commitmentId,
      title: draft.newTitle || commitment.title,
      stage: draft.newStage || commitment.stage || 'proposal',
      outcomeSummary: draft.statusSummary || commitment.outcomeSummary,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    // 4. Update Draft Status
    batch.update(adminDb.collection('mediation_drafts').doc(draftId), {
      status: 'approved',
      messageForPartner: editedMessage || draft.messageForPartner, // Store the final version
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    await batch.commit();

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error('Approval API Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
