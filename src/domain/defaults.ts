import type { AppSettings } from './types';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  units: 'metric',
  sounds: true,
  haptics: true,
  defaultRestSeconds: 120,
  countdownSeconds: 10,
  autoPause: true,
  autoPauseSpeedMps: 0.7,
  gpsAccuracyThresholdM: 30,
  hidePrivacyZone: false,
  privacyZoneRadiusM: 200,
  notifications: true,
  keepScreenAwake: true,
  claudeConnector: false,
};
