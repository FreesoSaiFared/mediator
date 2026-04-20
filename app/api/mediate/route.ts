import { NextRequest, NextResponse } from 'next/server';
import * as admin from 'firebase-admin';
import { GoogleGenAI, Type } from '@google/genai';
import { adminDb } from '@/lib/firebase-admin';
import { Commitment, User, CommitmentEvent, CommitmentStage } from '@/types';

const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export async function POST(req: NextRequest) {
  try {
    const { commitmentId, senderId, text, partnerId } = await req.json();

    if (!commitmentId || !senderId || !text || !partnerId) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // 2. Fetch Context
    const [commitmentDoc, senderDoc, partnerDoc] = await Promise.all([
      adminDb.collection('commitments').doc(commitmentId).get(),
      adminDb.collection('users').doc(senderId).get(),
      adminDb.collection('users').doc(partnerId).get(),
    ]);

    if (!commitmentDoc.exists || !senderDoc.exists || !partnerDoc.exists) {
      return NextResponse.json({ error: 'Context not found' }, { status: 404 });
    }

    const commitment = commitmentDoc.data() as Commitment;
    const sender = senderDoc.data() as User;
    const partner = partnerDoc.data() as User;

    const coupleDoc = await adminDb.collection('couples').doc(commitment.coupleId).get();
    const couple = coupleDoc.data();

    // 3. Fetch Recent Messages for History
    const eventsSnap = await adminDb.collection('commitment_events')
      .where('commitmentId', '==', commitmentId)
      .orderBy('createdAt', 'desc')
      .limit(20)
      .get();

    const history = eventsSnap.docs.map(m => {
      const data = m.data() as CommitmentEvent;
      const name = data.actorId === senderId ? (sender.displayName || 'User') : (data.actorId === 'ai' ? 'AI' : 'Partner');
      return `${name}: ${data.text}`;
    }).reverse().join('\n');

    // 4. Call Gemini
    const prompt = `
You are a human-centric, empathetic, and grounded AI mediator. 
Your tone should be "level" with the users—more like a wise friend or a relatable therapist than a clinical assistant. 
Avoid being overly formal, robotic, or task-oriented. Use natural, conversational language.
If the user mentions the "fifth wall" or technical aspects of AI memory, acknowledge it naturally but stay grounded in the human interaction.

You are currently mediating a shared commitment titled: "${commitment.title}".
Current Stage: "${commitment.stage || 'proposal'}".

Context: This app is used for big things that are important to both parties.
Relationship Mode: ${couple?.relationshipMode || 'FWB+'}
Dynamics: It is mostly Friso who will initiate a decision, but Vanessa can do this as well.
Penalty Mediator: Jeroen is currently acting as a penalty mediator. When Jeroen is involved, Vanessa feels more secure and takes more initiative. Adjust your mediation style to account for his presence.

The commitment follows these stages:
1. proposal: Initial idea, gathering thoughts.
2. clarity_check: Ensuring both understand what is being asked.
3. confirmation: Explicitly agreeing to the commitment.
4. preparation: Planning for the commitment.
5. day_of: The commitment is happening.
6. verification: Verifying the commitment was fulfilled.
7. repair: If missed, planning a repair action.
8. closed: The commitment is complete.

Background on ${sender.displayName || 'User'}: ${sender.llmMemory || 'None'}
Background on Partner: ${partner.llmMemory || 'None'}

Conversation History:
${history}

The latest message from ${sender.displayName || 'User'}: "${text}"

Your task is to:
1. Analyze the sentiment of the user's raw message. If extreme anger, hostility, or severe cognitive bias is detected, set "requiresCooldown" to true.
2. If "requiresCooldown" is true, DO NOT translate the message for the partner yet. Instead, provide a "messageForSender" that gently prompts the user to elaborate further on their feelings and cool down. Set "messageForPartner" to null.
3. If "requiresCooldown" is false, translate the message into a constructive, smooth, and reasonable message intended for their Partner ("messageForPartner"). For the "messageForSender", you MUST ask for user approval using a message like: 'I hear that you are frustrated about [insert topic]. Here is how I plan to explain this to your partner to get the best result. Do you approve?'
4. (Optional) Suggest a "newTitle" if needed.
5. (Optional) Provide a brief "outcomeSummary".
6. (Optional) Suggest a "newStage" if applicable.

Respond in JSON:
{
  "requiresCooldown": boolean,
  "messageForPartner": "string | null",
  "messageForSender": "string",
  "newTitle": "string | null",
  "outcomeSummary": "string | null",
  "newStage": "proposal" | "clarity_check" | "confirmation" | "preparation" | "day_of" | "verification" | "repair" | "closed" | null
}
    `;

    const result = await genAI.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            requiresCooldown: { type: Type.BOOLEAN },
            messageForPartner: { type: Type.STRING, nullable: true },
            messageForSender: { type: Type.STRING },
            newTitle: { type: Type.STRING, nullable: true },
            outcomeSummary: { type: Type.STRING, nullable: true },
            newStage: { type: Type.STRING, nullable: true }
          },
          required: ['requiresCooldown', 'messageForSender']
        }
      }
    });

    const response = JSON.parse(result.text || '{}');

    // 5. Cool-down Logic
    let releaseAt = null;
    if (response.requiresCooldown) {
      // 5 minute cool-down for high negativity
      releaseAt = new Date(Date.now() + 5 * 60 * 1000);
    }

    // 6. Write to Firestore
    const batch = adminDb.batch();

    // Save Raw Message (intended for AI)
    const rawMsgRef = adminDb.collection('commitment_events').doc();
    batch.set(rawMsgRef, {
      id: rawMsgRef.id,
      commitmentId: commitmentId,
      actorId: senderId,
      type: 'created',
      text,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    // Save AI Acknowledgment for Sender
    const ackMsgRef = adminDb.collection('commitment_events').doc();
    batch.set(ackMsgRef, {
      id: ackMsgRef.id,
      commitmentId: commitmentId,
      actorId: 'ai',
      type: 'clarified',
      text: response.messageForSender,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    let draftId = null;

    // Save Mediation Draft
    if (response.messageForPartner) {
      const draftRef = adminDb.collection('mediation_drafts').doc();
      draftId = draftRef.id;
      batch.set(draftRef, {
        id: draftRef.id,
        commitmentId: commitmentId,
        senderId,
        messageForPartner: response.messageForPartner,
        messageForSender: response.messageForSender,
        newTitle: response.newTitle,
        statusSummary: response.outcomeSummary,
        newStage: response.newStage,
        requiresCooldown: response.requiresCooldown,
        releaseAt: releaseAt ? admin.firestore.Timestamp.fromDate(releaseAt) : null,
        status: 'pending',
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });
    }

    // Update Commitment Metadata
    const commitmentUpdate: any = { updatedAt: admin.firestore.FieldValue.serverTimestamp() };
    if (response.outcomeSummary) commitmentUpdate.outcomeSummary = response.outcomeSummary;
    if (response.newStage) commitmentUpdate.stage = response.newStage;
    if (response.newTitle) commitmentUpdate.title = response.newTitle;
    
    batch.update(adminDb.collection('commitments').doc(commitmentId), commitmentUpdate);

    await batch.commit();

    return NextResponse.json({ success: true, draftId, requiresCooldown: response.requiresCooldown });

  } catch (error: any) {
    console.error('Mediation API Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
