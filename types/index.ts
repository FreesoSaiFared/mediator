export interface User {
  uid: string;
  displayName?: string;
  email: string;
  photoURL?: string;
  coupleId?: string;
  preferences?: string;
  supportStyle?: string;
  anxietyProfile?: string;
  avoidanceProfile?: string;
  llmMemory?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Couple {
  id: string;
  user1Id: string;
  user2Id?: string;
  code: string;
  sharedRules?: string;
  accountabilityMode?: string;
  proofDefaults?: any;
  repairDefaults?: any;
  createdAt: any;
}

export type EffortLevel = 'low' | 'medium' | 'high';
export type SocialIntensity = 'low' | 'medium' | 'high';
export type AnxietyRisk = 'low' | 'medium' | 'high';
export type CommitmentStatus = 'draft' | 'pending_confirmation' | 'active' | 'withdrawn_early' | 'withdrawn_late' | 'completed' | 'missed' | 'repair_pending' | 'repaired' | 'canceled';
export type CommitmentStage = 'proposal' | 'clarity_check' | 'confirmation' | 'preparation' | 'day_of' | 'verification' | 'repair' | 'closed';
export type ConsentState = 'yes' | 'no' | 'unsure';
export type ReluctanceLevel = 'none' | 'mild' | 'moderate' | 'strong';

export interface Commitment {
  id: string;
  coupleId: string;
  createdBy: string;
  title: string;
  description?: string;
  category?: string;
  proposedTime?: any;
  proposedLocation?: string;
  effortLevel?: EffortLevel;
  socialIntensity?: SocialIntensity;
  anxietyRisk?: AnxietyRisk;
  status: CommitmentStatus;
  stage: CommitmentStage;
  explicitConsentUser1?: ConsentState;
  explicitConsentUser2?: ConsentState;
  hiddenReluctanceUser1?: ReluctanceLevel;
  hiddenReluctanceUser2?: ReluctanceLevel;
  confidenceUser1?: number; // 0-100
  confidenceUser2?: number; // 0-100
  preparationPlan?: any;
  reconfirmationSchedule?: any[];
  withdrawalDeadline?: any;
  evidencePolicy?: any;
  outcomeSummary?: string;
  repairAction?: string;
  createdAt: any;
  updatedAt: any;
}

export type EventType = 'created' | 'clarified' | 'confirmed' | 'reconfirmed' | 'withdrawn' | 'reminder_sent' | 'checkin_submitted' | 'evidence_uploaded' | 'marked_missed' | 'repair_started' | 'repair_completed';

export interface CommitmentEvent {
  id: string;
  commitmentId: string;
  actorId: string; // uid or 'ai'
  type: EventType;
  text?: string;
  metadata?: any;
  createdAt: any;
}

export type EvidenceType = 'photo' | 'text_checkin' | 'mutual_confirmation' | 'optional_location';

export interface Evidence {
  id: string;
  commitmentId: string;
  submittedBy: string;
  type: EvidenceType;
  storagePath?: string;
  payload?: string;
  verifiedByAI?: boolean;
  verifiedByPartner?: boolean;
  createdAt: any;
}

export interface RepairPlan {
  id: string;
  commitmentId: string;
  initiatedBy: string;
  reason?: string;
  selectedRepairOption?: string;
  dueAt?: any;
  completedAt?: any;
  status: 'pending' | 'completed' | 'failed';
}

export interface ReliabilitySnapshot {
  id: string;
  coupleId: string;
  userId: string;
  totalCommitments: number;
  completedCount: number;
  withdrawnEarlyCount: number;
  withdrawnLateCount: number;
  missedCount: number;
  repairedCount: number;
  rollingReliabilityScore: number;
  updatedAt: any;
}

export interface TherapyMessage {
  id: string;
  userId: string;
  senderId: string; // uid or 'ai'
  text: string;
  createdAt: any;
}

export interface MediationDraft {
  id: string;
  commitmentId: string;
  senderId: string;
  messageForPartner: string;
  messageForSender: string;
  newTitle?: string | null;
  statusSummary?: string | null;
  newStage?: CommitmentStage | null;
  requiresCooldown?: boolean;
  releaseAt?: any;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: any;
}
