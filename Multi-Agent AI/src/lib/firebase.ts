import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import {
  addDoc,
  collection,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
  type Firestore,
} from 'firebase/firestore'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId,
)

let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null

if (isFirebaseConfigured) {
  try {
    app = initializeApp(firebaseConfig)
    auth = getAuth(app)
    db = getFirestore(app)
  } catch (err) {
    console.warn('Firebase init failed — falling back to local offline mode:', err)
    app = null
    auth = null
    db = null
  }
}

export { app, auth, db }

export interface CloudOperatorLogPayload {
  timestamp: string
  campus: string
  pilotEmail: string
  action: string
  busId: string
  targetStop: string
  batteryAfterPct: string
  reason: string
}

export interface CloudSimulationRunPayload {
  campus: string
  scenario: string
  energyWaitWeight: number
  fixedSummary: {
    avgWaitMin: number
    maxWaitMin: number
    passengersServed: number
    passengersRemaining: number
    energyKwh: number
    distanceKm: number
    fleetUtilizationPct: number
    minServiceViolations: number
  }
  smartSummary: {
    avgWaitMin: number
    maxWaitMin: number
    passengersServed: number
    passengersRemaining: number
    energyKwh: number
    distanceKm: number
    fleetUtilizationPct: number
    minServiceViolations: number
  }
}

/**
 * Safely writes an operator decision event to Firestore `operator_logs`.
 * Returns true if synced to cloud, false if offline / unavailable.
 */
export async function writeOperatorLogToCloud(
  payload: CloudOperatorLogPayload,
): Promise<boolean> {
  if (!db || !navigator.onLine) return false
  try {
    await addDoc(collection(db, 'operator_logs'), {
      ...payload,
      createdAt: serverTimestamp(),
    })
    return true
  } catch {
    return false
  }
}

/**
 * Safely loads recent `operator_logs` from Firestore for the given campus.
 * Returns null if offline, unconfigured, or permission denied (caller uses localStorage fallback).
 */
export async function loadOperatorLogsFromCloud(
  campus: string,
  maxItems = 50,
): Promise<(CloudOperatorLogPayload & { id: string })[] | null> {
  if (!db || !navigator.onLine) return null
  try {
    const q = query(
      collection(db, 'operator_logs'),
      where('campus', '==', campus),
      orderBy('createdAt', 'desc'),
      limit(maxItems),
    )
    const snap = await getDocs(q)
    return snap.docs.map((doc) => {
      const data = doc.data()
      return {
        id: doc.id,
        timestamp: String(data.timestamp ?? ''),
        campus: String(data.campus ?? campus),
        pilotEmail: String(data.pilotEmail ?? ''),
        action: String(data.action ?? 'Scenario Switch'),
        busId: String(data.busId ?? 'ALL'),
        targetStop: String(data.targetStop ?? ''),
        batteryAfterPct: String(data.batteryAfterPct ?? ''),
        reason: String(data.reason ?? ''),
      }
    })
  } catch {
    // Graceful fallback if Firestore index is building or rules reject unauthenticated reads
    try {
      const fallbackQ = query(collection(db, 'operator_logs'), limit(maxItems))
      const snap = await getDocs(fallbackQ)
      return snap.docs
        .map((doc) => {
          const data = doc.data()
          return {
            id: doc.id,
            timestamp: String(data.timestamp ?? ''),
            campus: String(data.campus ?? campus),
            pilotEmail: String(data.pilotEmail ?? ''),
            action: String(data.action ?? 'Scenario Switch'),
            busId: String(data.busId ?? 'ALL'),
            targetStop: String(data.targetStop ?? ''),
            batteryAfterPct: String(data.batteryAfterPct ?? ''),
            reason: String(data.reason ?? ''),
          }
        })
        .filter((e) => !campus || e.campus === campus)
    } catch {
      return null
    }
  }
}

/**
 * Safely logs a Compare Results simulation run to Firestore `simulation_runs`.
 */
export async function writeSimulationRunToCloud(
  payload: CloudSimulationRunPayload,
): Promise<boolean> {
  if (!db || !navigator.onLine) return false
  try {
    await addDoc(collection(db, 'simulation_runs'), {
      ...payload,
      timestamp: new Date().toISOString(),
      createdAt: serverTimestamp(),
    })
    return true
  } catch {
    return false
  }
}

/** Convert Firebase Auth error codes into clean, user-friendly messages */
export function formatFirebaseAuthError(err: unknown): {
  message: string
  isNetworkError: boolean
} {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : ''

  switch (code) {
    case 'auth/invalid-email':
      return { message: 'Please enter a valid pilot email address.', isNetworkError: false }
    case 'auth/user-not-found':
      return {
        message: 'No pilot account found for this email. Check Firebase Auth or use Demo Offline Mode.',
        isNetworkError: false,
      }
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return {
        message: 'Incorrect email or password. Double-check your pilot credentials.',
        isNetworkError: false,
      }
    case 'auth/too-many-requests':
      return {
        message: 'Too many failed attempts. Please wait a moment and try again.',
        isNetworkError: false,
      }
    case 'auth/user-disabled':
      return {
        message: 'This pilot account has been disabled.',
        isNetworkError: false,
      }
    case 'auth/network-request-failed':
      return {
        message: 'Network unavailable — continuing in Local Offline Mode.',
        isNetworkError: true,
      }
    default:
      return {
        message: 'Unable to sign in right now. Please try again or check your connection.',
        isNetworkError: false,
      }
  }
}
