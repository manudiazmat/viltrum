import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { notifyChange, onChange } from '../db/events';
import { applyPendingCommands, isConnectorOn, uploadSnapshot, watchCommands } from '../features/claudeConnector';
import { syncMyActivity } from '../features/streaks';
import { getMyProfile, listConversations, onNewMessages, type SocialProfile } from '../services/social/api';
import { socialConfigured } from '../services/social/config';

export type SocialStatus = 'off' | 'idle' | 'loading' | 'needs-profile' | 'ready' | 'error';

interface SocialState {
  status: SocialStatus;
  me: SocialProfile | null;
  error: string | null;
  unread: number;
  /** Signs in (anonymous, once per device), loads the profile and syncs activity. Safe to call often. */
  refresh: () => Promise<void>;
  setMe: (p: SocialProfile | null) => void;
  refreshUnread: () => Promise<void>;
}

let inflight: Promise<void> | null = null;
let stopLive: (() => void) | null = null;

export const useSocial = create<SocialState>((set, get) => ({
  status: socialConfigured ? 'idle' : 'off',
  me: null,
  error: null,
  unread: 0,
  refresh: async () => {
    if (!socialConfigured) return;
    if (inflight) return inflight;
    inflight = (async () => {
      if (get().status !== 'ready') set({ status: 'loading', error: null });
      try {
        const me = await getMyProfile();
        if (!me) {
          set({ status: 'needs-profile', me: null, error: null });
          return;
        }
        set({ status: 'ready', me, error: null });
        startLive();
        await Promise.all([syncMyActivity().catch(() => null), get().refreshUnread(), startConnector()]);
      } catch (e) {
        set({ status: get().me ? 'ready' : 'error', error: e instanceof Error ? e.message : String(e) });
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  },
  setMe: (p) => {
    const wasReady = get().status === 'ready';
    set({ me: p, status: p ? 'ready' : 'needs-profile' });
    if (p) {
      startLive();
      // A brand-new profile publishes its days at once, so streaks with friends start right.
      if (!wasReady)
        void syncMyActivity()
          .then(() => notifyChange('social'))
          .catch(() => null);
    } else {
      stopLiveUpdates();
      stopConnector();
      set({ unread: 0 });
    }
    notifyChange('social');
  },
  refreshUnread: async () => {
    if (get().status !== 'ready') return;
    try {
      const convs = await listConversations();
      set({ unread: convs.reduce((n, c) => n + c.unread, 0) });
    } catch {
      // keep the last known count
    }
  },
}));

/** One realtime subscription for every chat: keeps the unread badge and the lists fresh. */
function startLive() {
  if (stopLive) return;
  stopLive = onNewMessages(null, () => {
    void useSocial.getState().refreshUnread();
    notifyChange('social');
  });
}

export function stopLiveUpdates() {
  stopLive?.();
  stopLive = null;
}

// ── Claude connector: apply changes Claude asked for, keep the summary fresh ──

let stopWatch: (() => void) | null = null;

/** Called whenever Social is ready (boot, foreground, Social tab). Does nothing if the connector is off. */
export async function startConnector() {
  try {
    if (!(await isConnectorOn())) {
      stopConnector();
      return;
    }
    if (!stopWatch) stopWatch = watchCommands();
    await applyPendingCommands();
    await uploadSnapshot();
  } catch {
    // offline or server not ready: retried on the next foreground
  }
}

export function stopConnector() {
  stopWatch?.();
  stopWatch = null;
}

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (st) => {
    if (st === 'active' && socialConfigured) void useSocial.getState().refresh();
  });
}

let snapTimer: ReturnType<typeof setTimeout> | null = null;
onChange((topic) => {
  if (!socialConfigured || useSocial.getState().status !== 'ready') return;
  if (['sessions', 'plan', 'routines', 'exercises', 'goals', 'body', 'profile', 'records', 'custom', 'all'].includes(topic)) {
    if (snapTimer) clearTimeout(snapTimer);
    snapTimer = setTimeout(() => void uploadSnapshot().catch(() => null), 4000);
  }
  if (topic === 'settings') void startConnector();
});

// Training changes move the streak: mirror them to the server shortly after.
let syncTimer: ReturnType<typeof setTimeout> | null = null;
onChange((topic) => {
  if (!socialConfigured) return;
  if (topic !== 'sessions' && topic !== 'plan' && topic !== 'all') return;
  if (useSocial.getState().status !== 'ready') return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    void syncMyActivity()
      .then(() => notifyChange('social'))
      .catch(() => null);
  }, 1500);
});
