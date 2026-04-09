export interface User {
  uid: string;
  displayName?: string;
  email: string;
  photoURL?: string;
  coupleId?: string;
  preferences?: string;
  llmMemory?: string;
}

export interface Couple {
  id: string;
  user1Id: string;
  user2Id?: string;
  code: string;
  createdAt: any; // Firestore Timestamp
}

export type DisputeStage = 'discovery' | 'mapping' | 'negotiation' | 'resolution';

export interface Dispute {
  id: string;
  coupleId: string;
  title: string;
  status: 'active' | 'resolved';
  stage: DisputeStage;
  decision?: string;
  statusSummary?: string;
  conflictPoints?: string[];
  createdAt: any;
  updatedAt: any;
}

export interface Message {
  id: string;
  disputeId: string;
  senderId: string; // uid or 'ai'
  intendedFor?: string; // uid of the user this message is meant for (if sent by AI)
  text: string;
  createdAt: any;
}

export interface TherapyMessage {
  id: string;
  userId: string;
  senderId: string; // uid or 'ai'
  text: string;
  createdAt: any;
}

export interface ChatGPTSession {
  id: string;
  userId: string;
  disputeId?: string;
  title: string;
  status: 'active' | 'completed';
  summary?: string;
  createdAt: any;
  updatedAt: any;
}

export interface ChatGPTLog {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string; // Base64 encoded for privacy
  createdAt: any;
}

export interface DisputeHistory {
  id: string;
  disputeId: string;
  title: string;
  stage: DisputeStage;
  statusSummary?: string;
  conflictPoints?: string[];
  decision?: string;
  createdAt: any;
}

export interface MediationDraft {
  id: string;
  disputeId: string;
  senderId: string;
  messageForPartner: string;
  messageForSender: string;
  newTitle?: string | null;
  statusSummary?: string | null;
  conflictPoints?: string[] | null;
  newStage?: DisputeStage | null;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: any;
}
