import { Alert, Platform, View, type AlertButton } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';
import { create } from 'zustand';
import { duration, ease } from './motion';
import { Button, T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { neu, radius, space } from './theme/tokens';

/**
 * Web preview only. Browsers (and the sandboxed artifact frame) refuse or block
 * window.confirm, and React Native Web's Alert has no buttons. Alert.alert is
 * routed here so every confirmation flow works the same as the native
 * UIAlertController on iPhone.
 */
interface Dialog {
  title: string;
  message?: string;
  buttons: AlertButton[];
}

const useDialogs = create<{ queue: Dialog[]; push: (d: Dialog) => void; pop: () => void }>((set) => ({
  queue: [],
  push: (d) => set((s) => ({ queue: [...s.queue, d] })),
  pop: () => set((s) => ({ queue: s.queue.slice(1) })),
}));

export function installWebAlert() {
  if (Platform.OS !== 'web') return;
  Alert.alert = (title, message, buttons) => {
    useDialogs.getState().push({ title: title ?? '', message: message ?? undefined, buttons: buttons?.length ? buttons : [{ text: 'Aceptar' }] });
  };
}

export function DialogHost() {
  const { c } = useTheme();
  const d = useDialogs((s) => s.queue[0]);
  const pop = useDialogs((s) => s.pop);
  if (Platform.OS !== 'web' || !d) return null;
  const cancel = d.buttons.find((b) => b.style === 'cancel');
  const actions = d.buttons.filter((b) => b.style !== 'cancel');
  return (
    <Animated.View entering={FadeIn.duration(duration.small)} exiting={FadeOut.duration(duration.exit)} style={{ position: 'absolute', inset: 0, backgroundColor: c.scrim, alignItems: 'center', justifyContent: 'center', padding: space.lg, zIndex: 100 }}>
      <Animated.View entering={ZoomIn.duration(duration.enter).easing(ease.out).withInitialValues({ transform: [{ scale: 0.96 }] })} style={[{ width: '100%', maxWidth: 360, borderRadius: radius.card, padding: space.lg, gap: space.sm }, neu(c, 'raised', 8)]} accessibilityRole="alert">
        <T v="subheading">{d.title}</T>
        {d.message ? (
          <T v="body" tone="ink2">
            {d.message}
          </T>
        ) : null}
        <View style={{ gap: space.sm, marginTop: space.sm }}>
          {actions.map((b, i) => (
            <Button
              key={`${b.text}-${i}`}
              label={b.text ?? 'Aceptar'}
              variant={b.style === 'destructive' ? 'danger' : i === actions.length - 1 ? 'primary' : 'secondary'}
              onPress={() => {
                pop();
                b.onPress?.();
              }}
              full
            />
          ))}
          {cancel ? (
            <Button
              label={cancel.text ?? 'Cancelar'}
              variant="ghost"
              onPress={() => {
                pop();
                cancel.onPress?.();
              }}
              full
            />
          ) : null}
        </View>
      </Animated.View>
    </Animated.View>
  );
}
