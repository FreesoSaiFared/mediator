import { NextRequest, NextResponse } from 'next/server';
import * as admin from 'firebase-admin';
import { adminDb } from '@/lib/firebase-admin';
import { MediationDraft, Dispute } from '@/types';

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

    const disputeDoc = await adminDb.collection('disputes').doc(draft.disputeId).get();
    const dispute = disputeDoc.data() as Dispute;

    // Determine partnerId
    const coupleDoc = await adminDb.collection('couples').doc(dispute.coupleId).get();
    const coupleData = coupleDoc.data();
    const partnerId = coupleData?.user1Id === draft.senderId ? coupleData?.user2Id : coupleData?.user1Id;

    const batch = adminDb.batch();

    // 1. Save Translated Message for Partner
    const partnerMsgRef = adminDb.collection('messages').doc();
    batch.set(partnerMsgRef, {
      id: partnerMsgRef.id,
      disputeId: draft.disputeId,
      senderId: 'ai',
      intendedFor: partnerId,
      text: editedMessage || draft.messageForPartner,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    // 2. Update Dispute
    const isFinal = (editedMessage || draft.messageForPartner).includes('FINAL DECISION:');
    const disputeUpdate: any = { updatedAt: admin.firestore.FieldValue.serverTimestamp() };
    
    if (isFinal) {
      disputeUpdate.status = 'resolved';
      disputeUpdate.decision = editedMessage || draft.messageForPartner;
    }
    if (draft.newTitle) disputeUpdate.title = draft.newTitle;
    if (draft.newStage) disputeUpdate.stage = draft.newStage;

    batch.update(adminDb.collection('disputes').doc(draft.disputeId), disputeUpdate);

    // 3. Save History Snapshot
    const historyRef = adminDb.collection('dispute_history').doc();
    batch.set(historyRef, {
      id: historyRef.id,
      disputeId: draft.disputeId,
      title: draft.newTitle || dispute.title,
      stage: draft.newStage || dispute.stage || 'discovery',
      statusSummary: draft.statusSummary || dispute.statusSummary,
      conflictPoints: draft.conflictPoints || dispute.conflictPoints,
      decision: isFinal ? (editedMessage || draft.messageForPartner) : null,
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
