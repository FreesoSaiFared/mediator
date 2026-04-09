import * as admin from 'firebase-admin';

if (!admin.apps.length) {
  admin.initializeApp({
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'gen-lang-client-0630144113',
  });
}

export const adminDb = admin.firestore();
export const adminAuth = admin.auth();
