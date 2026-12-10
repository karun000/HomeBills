import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { collection, deleteDoc, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { Bill, categoryMeta } from '../data/mock';
import { db, logFirebaseError, logFirebaseEvent } from '../services/firebase';
import { useAuth } from './AuthContext';
import { adToBs, todayBs } from '../utils/nepaliDate';

type NewBill = Omit<Bill, 'id' | 'icon' | 'tint'>;
type SaveOptions = { backgroundSync?: boolean };
type Ctx = { bills: Bill[]; loading: boolean; syncing: boolean; syncError: string | null; addBill: (b: NewBill, options?: SaveOptions) => Promise<Bill>; updateBill: (id: string, p: Partial<Bill>, options?: SaveOptions) => Promise<void>; removeBill: (id: string) => Promise<void>; removeBills: (ids: string[]) => Promise<void> };
const BillsCtx = createContext<Ctx>({} as Ctx);
const isOfflineError = (error: unknown) => {
  const value = error as { code?: string; message?: string };
  return ['unavailable', 'deadline-exceeded', 'failed-precondition', 'network-request-failed'].includes(value?.code || '')
    || /network|offline|timeout|unavailable/i.test(value?.message || '');
};
type StoredBill = Omit<Bill, 'date'> & { date?: string; due?: string; status?: string; paidAt?: string };
const normaliseBill = (stored: StoredBill): Bill => {
  const { due, ...bill } = stored;
  delete bill.status;
  delete bill.paidAt;
  const storedDate = stored.date || due || todayBs();
  const year = Number(storedDate.slice(0, 4));
  const date = stored.calendar !== 'bs' && year >= 1900 && year <= 2040 ? adToBs(storedDate) : storedDate;
  return { ...bill, date, calendar: 'bs' };
};
export const useBills = () => useContext(BillsCtx);

export function BillsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth(); const [bills, setBills] = useState<Bill[]>([]); const [loading, setLoading] = useState(true); const [syncing, setSyncing] = useState(false); const [syncError, setSyncError] = useState<string | null>(null);
  const userId = user?.uid;
  const cacheFile = userId ? `${FileSystem.documentDirectory || ''}home-bills-${userId}.json` : '';
  const deletedFile = userId ? `${FileSystem.documentDirectory || ''}home-bills-deleted-${userId}.json` : '';
  const localRef = useRef<Bill[]>([]);
  const deletedRef = useRef<string[]>([]);
  const pendingCacheWrite = useRef(Promise.resolve());
  const persistLocal = useCallback(async (next: Bill[], requireCache = false) => {
    const previous = localRef.current;
    localRef.current = next;
    setBills(next);
    logFirebaseEvent('Local bill cache update started', { billCount: next.length, cacheEnabled: Boolean(cacheFile) });
    if (cacheFile) {
      try {
        const write = pendingCacheWrite.current.then(() => FileSystem.writeAsStringAsync(cacheFile, JSON.stringify(next)));
        pendingCacheWrite.current = write.catch(() => {});
        await write;
        logFirebaseEvent('Local bill cache update succeeded', { billCount: next.length });
      } catch (error) {
        logFirebaseError('Local bill cache update failed', error, { billCount: next.length });
        if (requireCache) {
          if (localRef.current === next) {
            localRef.current = previous;
            setBills(previous);
          }
          throw error;
        }
      }
    }
  }, [cacheFile]);
  const persistDeleted = useCallback(async (next: string[]) => {
    deletedRef.current = next;
    logFirebaseEvent('Local deletion queue update started', { queuedDeleteCount: next.length, cacheEnabled: Boolean(deletedFile) });
    if (deletedFile) {
      try {
        await FileSystem.writeAsStringAsync(deletedFile, JSON.stringify(next));
        logFirebaseEvent('Local deletion queue update succeeded', { queuedDeleteCount: next.length });
      } catch (error) {
        logFirebaseError('Local deletion queue update failed', error, { queuedDeleteCount: next.length });
      }
    }
  }, [deletedFile]);
  const cloudWrite = useCallback(async (bill: Bill) => {
    const documentPath = userId ? `users/${userId}/bills/${bill.id}` : null;
    if (!userId || !documentPath) {
      logFirebaseEvent('Bill write skipped: no authenticated user', { billId: bill.id });
      return;
    }
    try {
      logFirebaseEvent('Firestore bill write started', { uid: userId, documentPath });
      setSyncing(true);
      const clean = Object.fromEntries(Object.entries({ ...bill, updatedAt: bill.updatedAt || Date.now() }).filter(([, value]) => value !== undefined));
      await setDoc(doc(db, 'users', userId, 'bills', bill.id), clean);
      setSyncError(null);
      logFirebaseEvent('Firestore bill write succeeded', { uid: userId, documentPath });
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : 'Could not sync bills with Firebase.');
      logFirebaseError('Firestore bill write failed', error, { uid: userId, documentPath });
      throw error;
    } finally {
      setSyncing(false);
    }
  }, [userId]);
  useEffect(() => {
    let unsubscribe: undefined | (() => void); let retry: ReturnType<typeof setInterval> | undefined; let active = true;
    localRef.current = [];
    setLoading(true); setBills([]); setSyncError(null);
    logFirebaseEvent('Bills provider user session changed', { authenticated: Boolean(userId), uid: userId || null });
    if (!userId) { setLoading(false); logFirebaseEvent('Cloud bill sync skipped: no authenticated user'); return () => {}; }
    (async () => {
      let local: Bill[] = []; let deleted: string[] = [];
      try {
        local = (JSON.parse(await FileSystem.readAsStringAsync(cacheFile)) as StoredBill[]).map(normaliseBill);
        logFirebaseEvent('Local bill cache loaded', { billCount: local.length });
      } catch (error) {
        logFirebaseError('Local bill cache unavailable or invalid', error);
      }
      try {
        deleted = JSON.parse(await FileSystem.readAsStringAsync(deletedFile)) as string[];
        logFirebaseEvent('Local deletion queue loaded', { queuedDeleteCount: deleted.length });
      } catch (error) {
        logFirebaseError('Local deletion queue unavailable or invalid', error);
      }
      if (!active) return;
      localRef.current = local; deletedRef.current = deleted;
      setBills(local); setLoading(false);
      const startCloudListener = async () => {
        if (!active || unsubscribe) return;
        const collectionPath = `users/${userId}/bills`;
        logFirebaseEvent('Firestore bill listener starting', { uid: userId, collectionPath });
        unsubscribe = onSnapshot(collection(db, 'users', userId, 'bills'), async snapshot => {
          const remote = snapshot.docs.map(d => {
            const stored = d.data() as StoredBill;
            const bill = normaliseBill(stored);
            if (stored.due !== undefined) void cloudWrite(bill).catch(() => {});
            return bill;
          });
          logFirebaseEvent('Firestore bill snapshot received', {
            uid: userId,
            collectionPath,
            remoteBillCount: remote.length,
            fromCache: snapshot.metadata.fromCache,
            hasPendingWrites: snapshot.metadata.hasPendingWrites,
          });
          const removed = new Set(deletedRef.current);
          const remoteById = new Map(remote.filter((bill) => !removed.has(bill.id)).map(b => [b.id, b]));
          if (removed.size) {
            try {
              logFirebaseEvent('Queued Firestore bill deletions started', { uid: userId, deleteCount: removed.size });
              await Promise.all([...removed].map(id => deleteDoc(doc(db, 'users', userId, 'bills', id))));
              await persistDeleted([]);
              logFirebaseEvent('Queued Firestore bill deletions succeeded', { uid: userId, deleteCount: removed.size });
            } catch (error) {
              logFirebaseError('Queued Firestore bill deletions failed', error, { uid: userId, deleteCount: removed.size });
              if (!isOfflineError(error)) setSyncError(error instanceof Error ? error.message : 'Could not delete bills from Firebase.');
            }
          }
          const currentLocal = localRef.current;
          logFirebaseEvent('Bill sync reconciliation started', { localBillCount: currentLocal.length, remoteBillCount: remote.length });
          for (const bill of currentLocal) {
            const cloud = remoteById.get(bill.id);
            if (!cloud || (bill.updatedAt || 0) > (cloud.updatedAt || 0)) {
              try { await cloudWrite(bill); } catch {}
            }
          }
          if (active) {
            const merged = [...remoteById.values()]; const mergedIds = new Set(merged.map(b => b.id));
            const latestLocal = localRef.current;
            latestLocal.filter(b => !removed.has(b.id) && !mergedIds.has(b.id)).forEach(b => merged.push(b));
            latestLocal.forEach(b => { const i = merged.findIndex(x => x.id === b.id); if (i >= 0 && (b.updatedAt || 0) > (merged[i].updatedAt || 0)) merged[i] = b; });
            await persistLocal(merged);
            logFirebaseEvent('Bill sync reconciliation completed', { mergedBillCount: merged.length });
          }
        }, (error) => {
          unsubscribe?.(); unsubscribe = undefined;
          logFirebaseError('Firestore bill listener failed', error, { uid: userId, collectionPath });
          if (!isOfflineError(error)) setSyncError(error.message || 'Could not read bills from Firebase.');
        });
      };
      await startCloudListener();
      if (!active) return;
      logFirebaseEvent('Firestore listener retry timer scheduled', { intervalMs: 15000 });
      retry = setInterval(startCloudListener, 15000);
    })();
    return () => { active = false; unsubscribe?.(); if (retry) clearInterval(retry); };
  }, [userId, cacheFile, deletedFile, cloudWrite, persistDeleted, persistLocal]);
  const addBill = useCallback(async (input: NewBill, options?: SaveOptions) => {
    const meta = categoryMeta[input.category] || { icon: 'mdi:file-document-outline', tint: '#1F6FEB' };
    const bill: Bill = {
      ...input, id: `${Date.now()}-${Math.random()}`, icon: meta.icon, tint: meta.tint,
      calendar: 'bs', updatedAt: Date.now(),
    };
    await persistLocal([bill, ...localRef.current], options?.backgroundSync);
    const sync = cloudWrite(bill);
    if (options?.backgroundSync) void sync.catch(() => {});
    else await sync;
    return bill;
  }, [cloudWrite, persistLocal]);

  const updateBill = useCallback(async (id: string, patch: Partial<Bill>, options?: SaveOptions) => {
    const current = localRef.current.find((bill) => bill.id === id);
    if (!current) return;
    const updated = { ...current, ...patch, calendar: 'bs' as const, updatedAt: Date.now() };
    await persistLocal(localRef.current.map((bill) => bill.id === id ? updated : bill), options?.backgroundSync);
    const sync = cloudWrite(updated);
    if (options?.backgroundSync) void sync.catch(() => {});
    else await sync;
  }, [cloudWrite, persistLocal]);
  const removeBills = useCallback(async (ids: string[]) => {
    const idSet = new Set(ids);
    await persistLocal(bills.filter(b => !idSet.has(b.id)));
    logFirebaseEvent('Bill deletion requested', { requestedDeleteCount: ids.length, authenticated: Boolean(userId), uid: userId || null });
    if (userId) void (async () => {
      try {
        setSyncing(true);
        logFirebaseEvent('Firestore bill deletions started', { uid: userId, deleteCount: idSet.size });
        await Promise.all([...idSet].map(id => deleteDoc(doc(db, 'users', userId, 'bills', id))));
        await persistDeleted(deletedRef.current.filter(id => !idSet.has(id)));
        setSyncError(null);
        logFirebaseEvent('Firestore bill deletions succeeded', { uid: userId, deleteCount: idSet.size });
      } catch (error) {
        logFirebaseError('Firestore bill deletions failed', error, { uid: userId, deleteCount: idSet.size });
        if (isOfflineError(error)) {
          await persistDeleted([...new Set([...deletedRef.current, ...idSet])]);
          logFirebaseEvent('Firestore deletions queued for retry', { queuedDeleteCount: deletedRef.current.length });
        } else setSyncError(error instanceof Error ? error.message : 'Could not delete bills from Firebase.');
      } finally {
        setSyncing(false);
      }
    })();
  }, [bills, persistDeleted, persistLocal, userId]);
  const removeBill = useCallback(async (id: string) => removeBills([id]), [removeBills]);
  const value = useMemo(() => ({ bills, loading, syncing, syncError, addBill, updateBill, removeBill, removeBills }), [bills, loading, syncing, syncError, addBill, updateBill, removeBill, removeBills]);
  return <BillsCtx.Provider value={value}>{children}</BillsCtx.Provider>;
}
