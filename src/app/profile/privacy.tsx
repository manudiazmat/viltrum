import { View } from 'react-native';
import { Screen, StackHeader } from '../../ui/layout';
import { Card, Row, SectionHeader, Spacer, T } from '../../ui/primitives';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { space } from '../../ui/theme/tokens';

const INTEGRATIONS: { name: string; state: string; detail: string }[] = [
  { name: 'Perfil social', state: 'Opcional', detail: 'Solo si lo creas en Social: tu nombre, tu foto, tus mensajes y qué días entrenaste o descansaste se guardan en el servidor de la app para tus amigos. Puedes borrarlo todo desde Social › tu perfil.' },
  { name: 'Conector de la app de Claude', state: 'Opcional', detail: 'Solo si lo activas en Social: se sube a tu servidor un resumen de tus entrenamientos (fechas, disciplinas, duración, distancia, series, plan, rutinas, objetivos y peso) para que Claude lo lea con tu enlace personal. Nunca rutas GPS ni fotos. Al desactivarlo se borra del servidor.' },
  { name: 'Copia completa en la nube', state: 'No activa', detail: 'Las rutas GPS, las fotos de progreso y las medidas (salvo el peso, si usas el conector) no salen del iPhone.' },
  { name: 'Apple Health', state: 'No implementado', detail: 'Requiere un módulo nativo de HealthKit y permisos específicos. La frecuencia cardíaca se muestra solo cuando hay una fuente compatible.' },
  { name: 'Apple Watch', state: 'No implementado', detail: 'Requiere una app de watchOS. El modelo de sesiones ya admite métricas por disciplina.' },
  { name: 'Notificaciones', state: 'Activo (locales)', detail: 'Solo avisos locales de temporizadores. Sin notificaciones remotas.' },
  { name: 'Entrenador IA', state: 'Opcional', detail: 'Solo cuando le preguntas: se envía un resumen de texto de tus entrenamientos recientes, tu plan, tus rutinas y tus objetivos a Claude (Anthropic) a través del servidor de la app. Puede proponerte cambios, pero solo se aplican si pulsas «Aplicar». La conversación se guarda solo en este dispositivo.' },
];

export default function Privacy() {
  const { c } = useTheme();
  return (
    <Screen header={<StackHeader title="Privacidad" />}>
      <SectionHeader title="Qué se guarda" />
      <Card style={{ gap: space.sm }}>
        <T v="body">Tus entrenamientos se guardan en una base de datos local en este iPhone: sesiones, series, rutas GPS, medidas y fotos.</T>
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
          ['Fotos y cámara', 'Solo cuando añades una foto de progreso o tu foto de perfil.'],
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
