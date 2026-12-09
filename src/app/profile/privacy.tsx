import { View } from 'react-native';
import { Screen, StackHeader } from '../../ui/layout';
import { Card, Row, SectionHeader, Spacer, T } from '../../ui/primitives';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { space } from '../../ui/theme/tokens';

const INTEGRATIONS: { name: string; state: string; detail: string }[] = [
  { name: 'Cuenta personal', state: 'Preparado, no activo', detail: 'Los datos tienen identificadores únicos y marcas de tiempo para poder sincronizarse en el futuro.' },
  { name: 'Sincronización en la nube', state: 'Preparado, no activo', detail: 'Ningún dato sale del iPhone. Hará falta un servidor y tu consentimiento explícito.' },
  { name: 'Apple Health', state: 'No implementado', detail: 'Requiere un módulo nativo de HealthKit y permisos específicos. La frecuencia cardíaca se muestra solo cuando hay una fuente compatible.' },
  { name: 'Apple Watch', state: 'No implementado', detail: 'Requiere una app de watchOS. El modelo de sesiones ya admite métricas por disciplina.' },
  { name: 'Notificaciones', state: 'Activo (locales)', detail: 'Solo avisos locales de temporizadores. Sin notificaciones remotas.' },
  { name: 'Funciones de IA', state: 'No implementado', detail: 'Nada se analiza fuera del dispositivo.' },
];

export default function Privacy() {
  const { c } = useTheme();
  return (
    <Screen header={<StackHeader title="Privacidad" />}>
      <SectionHeader title="Qué se guarda" />
      <Card style={{ gap: space.sm }}>
        <T v="body">Todo se guarda en una base de datos local en este iPhone: sesiones, series, rutas GPS, medidas y fotos.</T>
        <T v="body" tone="ink2">Las rutas no se publican ni se comparten en tiempo real. Las fotos de progreso se copian a una carpeta privada de la app, no al carrete.</T>
        <T v="body" tone="ink2">La ubicación solo se usa mientras una actividad con GPS está en curso. Puedes ocultar el inicio y el final de tus rutas con la zona privada.</T>
      </Card>
      <Spacer h={space.xl} />
      <SectionHeader title="Permisos" />
      <Card style={{ gap: space.sm }}>
        {[
          ['Ubicación «Al usar la app»', 'Para medir distancia y ritmo y dibujar el recorrido.'],
          ['Ubicación «Siempre»', 'Para seguir registrando con el iPhone bloqueado. Solo mientras hay una actividad en curso.'],
          ['Notificaciones', 'Para avisarte del fin de un descanso o un round con la pantalla bloqueada.'],
          ['Fotos y cámara', 'Solo cuando añades una foto de progreso.'],
        ].map(([t, d]) => (
          <View key={t}>
            <T v="bodyMedium">{t}</T>
            <T v="meta" tone="muted">{d}</T>
          </View>
        ))}
      </Card>
      <Spacer h={space.xl} />
      <SectionHeader title="Integraciones" />
      <Card style={{ gap: space.md }}>
        {INTEGRATIONS.map((i) => (
          <View key={i.name} style={{ gap: 2 }}>
            <Row justify="space-between">
              <T v="bodyMedium">{i.name}</T>
              <T v="meta" color={i.state.startsWith('Activo') ? c.positive : c.muted}>{i.state}</T>
            </Row>
            <T v="meta" tone="muted">{i.detail}</T>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
