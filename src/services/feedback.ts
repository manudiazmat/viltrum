import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * Sound, haptics and local notifications for timers.
 * In the foreground the app plays the cue itself; for the moments that fall
 * while the phone is locked, the same cues are scheduled as local
 * notifications (cancelled as soon as the user pauses or comes back).
 */

type Cue = 'bell' | 'beep' | 'rest';
const SOURCES: Record<Cue, number> = {
  bell: require('../../assets/sounds/bell.wav'),
  beep: require('../../assets/sounds/beep.wav'),
  rest: require('../../assets/sounds/rest.wav'),
};

const players: Partial<Record<Cue, AudioPlayer>> = {};
let audioReady = false;
let prefs = { sounds: true, haptics: true, notifications: true };

export function setFeedbackPrefs(p: Partial<typeof prefs>) {
  prefs = { ...prefs, ...p };
}

async function ensureAudio() {
  if (audioReady) return;
  audioReady = true;
  try {
    await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false, allowsRecording: false });
  } catch {
    // web or unsupported: ignore
  }
}

export async function playCue(cue: Cue) {
  if (!prefs.sounds) return;
  await ensureAudio();
  try {
    let p = players[cue];
    if (!p) {
      p = createAudioPlayer(SOURCES[cue]);
      players[cue] = p;
    }
    await p.seekTo(0);
    p.play();
  } catch {
    // never let a sound failure break a timer
  }
}

export function tap(kind: 'light' | 'medium' | 'heavy' | 'select' = 'light') {
  if (!prefs.haptics || Platform.OS === 'web') return;
  if (kind === 'select') {
    Haptics.selectionAsync().catch(() => {});
    return;
  }
  const style = kind === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy : kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light;
  Haptics.impactAsync(style).catch(() => {});
}

export function notifyHaptic(kind: 'success' | 'warning' | 'error') {
  if (!prefs.haptics || Platform.OS === 'web') return;
  const t = kind === 'success' ? Haptics.NotificationFeedbackType.Success : kind === 'warning' ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Error;
  Haptics.notificationAsync(t).catch(() => {});
}

// ── Local notifications ────────────────────────────────────────────────────

let handlerSet = false;
export function initNotifications() {
  if (handlerSet || Platform.OS === 'web') return;
  handlerSet = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: false, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web' || !prefs.notifications) return false;
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  const req = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  return req.granted;
}

const scheduled = new Map<string, string[]>();

/** Schedules timer cues for when the app is not in the foreground. */
export async function scheduleCues(group: string, cues: { inMs: number; title: string; body: string; cue: Cue }[]) {
  await cancelCues(group);
  if (Platform.OS === 'web' || !prefs.notifications) return;
  if (!(await ensureNotificationPermission())) return;
  const ids: string[] = [];
  for (const c of cues.slice(0, 48)) {
    if (c.inMs < 1000) continue;
    try {
      const id = await Notifications.scheduleNotificationAsync({
        content: { title: c.title, body: c.body, sound: prefs.sounds ? `${c.cue}.wav` : undefined },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.round(c.inMs / 1000), repeats: false },
      });
      ids.push(id);
    } catch {
      // iOS caps pending notifications at 64; ignore the overflow
    }
  }
  scheduled.set(group, ids);
}

export async function cancelCues(group: string) {
  const ids = scheduled.get(group);
  if (!ids || Platform.OS === 'web') return;
  scheduled.delete(group);
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
}
