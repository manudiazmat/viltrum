import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useApp } from '../../state/app';
import { FloatingTabBar } from '../../ui/FloatingTabBar';

export default function TabsLayout() {
  const onboarded = useApp((s) => s.profile?.onboarded ?? false);
  if (!onboarded) return <Redirect href="/welcome" />;
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <FloatingTabBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: 'Hoy' }} />
      <Tabs.Screen name="train" options={{ title: 'Entrenar' }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
      <Tabs.Screen name="progress" options={{ title: 'Progreso' }} />
      <Tabs.Screen name="social" options={{ title: 'Social' }} />
    </Tabs>
  );
}
