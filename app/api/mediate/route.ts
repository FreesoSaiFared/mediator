import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { adminDb } from '@/lib/firebase-admin';
import { Dispute, User, Message, DisputeStage } from '@/types';

const genAI = new GoogleGenAI(process.env.GEMINI_API_KEY || '');

export async function POST(req: NextRequest) {
  try {
    const { disputeId, senderId, text, partnerId, chatgptResult } = await req.json();

    if (!disputeId || !senderId || (!text && !chatgptResult) || !partnerId) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // 1. Handle ChatGPT Result if provided
    if (chatgptResult) {
      const sessionsSnap = await adminDb.collection('chatgpt_sessions')
        .where('disputeId', '==', disputeId)
        .where('userId', '==', senderId)
        .where('status', '==', 'active')
        .get();

      let sessionId;
      if (sessionsSnap.empty) {
        const sessionRef = await adminDb.collection('chatgpt_sessions').add({
          userId: senderId,
          disputeId,
          title: `Consultation`,
          status: 'active',
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        sessionId = sessionRef.id;
      } else {
        sessionId = sessionsSnap.docs[0].id;
      }

      await adminDb.collection('chatgpt_logs').add({
        sessionId,
        role: 'assistant',
        content: chatgptResult,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });
    }

    // 2. Fetch Context
    const [disputeDoc, senderDoc, partnerDoc] = await Promise.all([
      adminDb.collection('disputes').doc(disputeId).get(),
      adminDb.collection('users').doc(senderId).get(),
      adminDb.collection('users').doc(partnerId).get(),
    ]);

    if (!disputeDoc.exists || !senderDoc.exists || !partnerDoc.exists) {
      return NextResponse.json({ error: 'Context not found' }, { status: 404 });
    }

    const dispute = disputeDoc.data() as Dispute;
    const sender = senderDoc.data() as User;
    const partner = partnerDoc.data() as User;

    // 2. Fetch ChatGPT Context (optional but helpful)
    let chatgptContext = '';
    const sessionsSnap = await adminDb.collection('chatgpt_sessions')
      .where('disputeId', '==', disputeId)
      .where('userId', '==', senderId)
      .where('status', '==', 'active')
      .get();

    if (!sessionsSnap.empty) {
      const logsSnap = await adminDb.collection('chatgpt_logs')
        .where('sessionId', '==', sessionsSnap.docs[0].id)
        .orderBy('createdAt', 'desc')
        .limit(5)
        .get();

      chatgptContext = logsSnap.docs.map(l => {
        const data = l.data();
        const content = data.content;
        let decoded = content;
        try {
          if (/^[A-Za-z0-9+/=]+$/.test(content)) {
            decoded = Buffer.from(content, 'base64').toString('utf-8');
          }
        } catch (e) {}
        return `${data.role === 'user' ? 'Mediator (as User)' : 'ChatGPT'}: ${decoded}`;
      }).reverse().join('\n');
    }

    // 3. Fetch Recent Messages for History
    const messagesSnap = await adminDb.collection('messages')
      .where('disputeId', '==', disputeId)
      .orderBy('createdAt', 'desc')
      .limit(20)
      .get();

    const history = messagesSnap.docs.map(m => {
      const data = m.data() as Message;
      const name = data.senderId === senderId ? (sender.displayName || 'User') : (data.senderId === 'ai' ? 'AI' : 'Partner');
      let target = '';
      if (data.intendedFor) {
        target = data.intendedFor === senderId ? ` (to ${sender.displayName || 'User'})` : ` (to Partner)`;
      }
      return `${name}${target}: ${data.text}`;
    }).reverse().join('\n');

    // 4. Call Gemini
    const model = genAI.getGenerativeModel({ model: 'gemini-3-flash-preview' });

    const prompt = `
You are a human-centric, empathetic, and grounded AI mediator. 
Your tone should be "level" with the users—more like a wise friend or a relatable therapist than a clinical assistant. 
Avoid being overly formal, robotic, or task-oriented. Use natural, conversational language.
If the user mentions the "fifth wall" or technical aspects of AI memory, acknowledge it naturally but stay grounded in the human interaction.

You are currently mediating a dispute titled: "${dispute.title}".
Current Mediation Stage: "${dispute.stage || 'discovery'}".

The mediation follows these stages:
1. discovery: Gathering individual perspectives and venting.
2. mapping: Identifying core friction points and shared interests.
3. negotiation: Brainstorming solutions and compromises.
4. resolution: Formalizing the final decision.

Background on ${sender.displayName || 'User'}: ${sender.llmMemory || 'None'}
Background on Partner: ${partner.llmMemory || 'None'}

${chatgptContext ? `Latest ChatGPT Consultation: \n${chatgptContext}\n` : ''}

Conversation History:
${history}

The latest message from ${sender.displayName || 'User'}: "${text}"

Your task is to:
1. Analyze the sentiment of the user's raw message. If extreme anger, hostility, or severe cognitive bias is detected, set "requiresCooldown" to true.
2. If "requiresCooldown" is true, DO NOT translate the message for the partner yet. Instead, provide a "messageForSender" that gently prompts the user to elaborate further on their feelings and cool down. Set "messageForPartner" to null.
3. If "requiresCooldown" is false, translate the message into a constructive, smooth, and reasonable message intended for their Partner ("messageForPartner"). For the "messageForSender", you MUST ask for user approval using a message like: 'I hear that you are frustrated about [insert topic]. Here is how I plan to explain this to your partner to get the best result. Do you approve?'
4. (Optional) Suggest a "newTitle" if needed.
5. (Optional) Provide a brief "statusSummary".
6. (Optional) Provide a list of "conflictPoints".
7. (Optional) Suggest a "newStage" if applicable.

Respond in JSON:
{
  "requiresCooldown": boolean,
  "messageForPartner": "string | null",
  "messageForSender": "string",
  "newTitle": "string | null",
  "statusSummary": "string | null",
  "conflictPoints": ["string"] | null,
  "newStage": "discovery" | "mapping" | "negotiation" | "resolution" | null
}
    `;

    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            requiresCooldown: { type: Type.BOOLEAN },
            messageForPartner: { type: Type.STRING, nullable: true },
            messageForSender: { type: Type.STRING },
            newTitle: { type: Type.STRING, nullable: true },
            statusSummary: { type: Type.STRING, nullable: true },
            conflictPoints: { type: Type.ARRAY, items: { type: Type.STRING }, nullable: true },
            newStage: { type: Type.STRING, nullable: true }
          },
          required: ['requiresCooldown', 'messageForSender']
        }
      }
    });

    const response = JSON.parse(result.response.text());

    // 5. Cool-down Logic
    let releaseAt = null;
    if (response.requiresCooldown) {
      // 5 minute cool-down for high negativity
      releaseAt = new Date(Date.now() + 5 * 60 * 1000);
    }

    // 6. Write to Firestore
    const batch = adminDb.batch();

    // Save Raw Message (intended for AI)
    const rawMsgRef = adminDb.collection('messages').doc();
    batch.set(rawMsgRef, {
      id: rawMsgRef.id,
      disputeId,
      senderId,
      text,
      intendedFor: 'ai',
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    // Save AI Acknowledgment for Sender
    const ackMsgRef = adminDb.collection('messages').doc();
    batch.set(ackMsgRef, {
      id: ackMsgRef.id,
      disputeId,
      senderId: 'ai',
      text: response.messageForSender,
      intendedFor: senderId,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    let draftId = null;

    // Save Mediation Draft
    if (response.messageForPartner) {
      const draftRef = adminDb.collection('mediation_drafts').doc();
      draftId = draftRef.id;
      batch.set(draftRef, {
        id: draftRef.id,
        disputeId,
        senderId,
        messageForPartner: response.messageForPartner,
        messageForSender: response.messageForSender,
        newTitle: response.newTitle,
        statusSummary: response.statusSummary,
        conflictPoints: response.conflictPoints,
        newStage: response.newStage,
        requiresCooldown: response.requiresCooldown,
        releaseAt: releaseAt ? admin.firestore.Timestamp.fromDate(releaseAt) : null,
        status: 'pending',
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });
    }

    // Update Dispute Metadata
    const disputeUpdate: any = { updatedAt: admin.firestore.FieldValue.serverTimestamp() };
    if (response.statusSummary) disputeUpdate.statusSummary = response.statusSummary;
    if (response.conflictPoints) disputeUpdate.conflictPoints = response.conflictPoints;
    
    batch.update(adminDb.collection('disputes').doc(disputeId), disputeUpdate);

    await batch.commit();

    return NextResponse.json({ success: true, draftId, requiresCooldown: response.requiresCooldown });

  } catch (error: any) {
    console.error('Mediation API Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
