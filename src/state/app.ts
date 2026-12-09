import { create } from 'zustand';
import { getProfile, getSettings, setSetting } from '../db/repos/core';
import { onChange } from '../db/events';
import { DEFAULT_SETTINGS } from '../domain/defaults';
import type { AppSettings, UserProfile } from '../domain/types';
import { setFeedbackPrefs } from '../services/feedback';

interface AppState {
  ready: boolean;
  settings: AppSettings;
  profile: UserProfile | null;
  load: () => Promise<void>;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
}

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  settings: DEFAULT_SETTINGS,
  profile: null,
  load: async () => {
    const [settings, profile] = await Promise.all([getSettings(), getProfile()]);
    setFeedbackPrefs({ sounds: settings.sounds, haptics: settings.haptics, notifications: settings.notifications });
    set({ settings, profile, ready: true });
  },
  updateSetting: async (key, value) => {
    set({ settings: { ...get().settings, [key]: value } });
    await setSetting(key, value);
    const s = get().settings;
    setFeedbackPrefs({ sounds: s.sounds, haptics: s.haptics, notifications: s.notifications });
  },
}));

// Keep profile/settings fresh when they change elsewhere (import, wipe).
onChange((topic) => {
  if (topic === 'profile' || topic === 'settings' || topic === 'all') void useApp.getState().load();
});
