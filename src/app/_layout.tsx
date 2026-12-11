import '../services/tracking'; // registers the background location task before anything else
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getDb } from '../db/client';
import { initNotifications } from '../services/feedback';
import { resumeTrackingAfterRestart } from '../services/tracking';
import { useApp } from '../state/app';
import { useSocial } from '../state/social';
import { DialogHost, installWebAlert } from '../ui/DialogHost';
import { Button, T } from '../ui/primitives';
import { neu } from '../ui/theme/tokens';
import { ThemeProvider, useTheme } from '../ui/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync().catch(() => {});

installWebAlert();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Archivo_600SemiBold, Archivo_700Bold });
  const [dbError, setDbError] = useState<Error | null>(null);
  const ready = useApp((s) => s.ready);
  const load = useApp((s) => s.load);

  const boot = () => {
    setDbError(null);
    getDb()
      .then(load)
      .then(() => resumeTrackingAfterRestart().catch(() => null))
      .then(() => {
        // Social is optional and never blocks the app: sign in and sync in the background.
        void useSocial.getState().refresh();
      })
      .catch((e: unknown) => setDbError(e instanceof Error ? e : new Error(String(e))));
  };

  useEffect(() => {
    initNotifications();
    boot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const done = (fontsLoaded || !!fontError) && (ready || !!dbError);
  useEffect(() => {
    if (done) SplashScreen.hideAsync().catch(() => {});
  }, [done]);

  if (!done) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <WebFrame>
            {dbError ? <BootError error={dbError} onRetry={boot} /> : <Navigator />}
            <DialogHost />
          </WebFrame>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Navigator() {
  const { c, scheme } = useTheme();
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.ground).catch(() => {});
  }, [c.ground]);
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.ground }, animation: 'default' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="welcome" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="plan/edit" options={{ presentation: 'modal' }} />
        <Stack.Screen name="plan/template-day" options={{ presentation: 'modal' }} />
        <Stack.Screen name="train/log" options={{ presentation: 'modal' }} />
        <Stack.Screen name="train/exercise-edit" options={{ presentation: 'modal' }} />
        <Stack.Screen name="train/custom/edit" options={{ presentation: 'modal' }} />
        <Stack.Screen name="progress/body-new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="profile/goal-edit" options={{ presentation: 'modal' }} />
        <Stack.Screen name="train/strength/session" options={{ gestureEnabled: false }} />
        <Stack.Screen name="train/gps/live" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="train/combat" options={{ gestureEnabled: false }} />
        <Stack.Screen name="train/hiit" options={{ gestureEnabled: false }} />
        <Stack.Screen name="social/profile" options={{ presentation: 'modal' }} />
        <Stack.Screen name="social/add-friend" options={{ presentation: 'modal' }} />
        <Stack.Screen name="social/new-group" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}

/** In a browser wider than a phone, the app sits in a phone-sized raised frame. On iPhone it is a no-op. */
function WebFrame({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const { width, height } = useWindowDimensions();
  if (Platform.OS !== 'web') return <>{children}</>;
  const wide = width > 600 && height > 640;
  return (
    <View style={{ flex: 1, backgroundColor: wide ? c.raised : c.ground, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[{ flex: 1, width: '100%', maxWidth: 430, overflow: 'hidden' }, wide ? [{ maxHeight: 900, marginVertical: 20, borderRadius: 44 }, neu(c, 'raised', 14)] : null]}>{children}</View>
    </View>
  );
}

function BootError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.ground, padding: 24, justifyContent: 'center', gap: 16 }}>
      <T v="title">No se pudo abrir la base de datos</T>
      <T v="body" tone="ink2">
        {error.message}
      </T>
      <T v="meta" tone="muted">
        Tus datos no se han borrado. Cierra la app y vuelve a abrirla; si sigue fallando, restaura una copia de seguridad desde Perfil.
      </T>
      <Button label="Reintentar" onPress={onRetry} />
    </View>
  );
}
