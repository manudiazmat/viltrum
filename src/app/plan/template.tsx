import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { View } from 'react-native';
import { getActiveTemplate } from '../../db/repos/plan';
import { DAY_LONG } from '../../domain/time';
import { useQuery } from '../../state/useQuery';
import { Screen, StackHeader } from '../../ui/layout';
import { Card, IconButton, Press, Row, Spacer, T } from '../../ui/primitives';
import { SportGlyph } from '../../ui/sport';
import { ErrorState, LoadingList } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { space } from '../../ui/theme/tokens';

export default function TemplateScreen() {
  const { c } = useTheme();
  const q = useQuery(getActiveTemplate, [], ['plan']);
  const tpl = q.data;
  return (
    <Screen header={<StackHeader title="Semana base" />}>
      <T v="body" tone="ink2">
        Esta estructura se usa al pulsar «Aplicar a esta semana» en Plan. Cambiarla no modifica lo que ya está planificado.
      </T>
      <Spacer h={space.lg} />
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : null}
      {!tpl && !q.error ? <LoadingList rows={7} /> : null}
      {tpl ? (
        <View style={{ gap: space.sm }}>
          {[1, 2, 3, 4, 5, 6, 7].map((wd) => {
            const items = tpl.days.filter((d) => d.weekday === wd);
            return (
              <Card key={wd} pad={space.md}>
                <Row justify="space-between">
                  <T v="subheading">{DAY_LONG[wd - 1].charAt(0).toUpperCase() + DAY_LONG[wd - 1].slice(1)}</T>
                  <IconButton size={36} label={`Añadir al ${DAY_LONG[wd - 1]}`} icon={<Plus size={18} color={c.ink} />} onPress={() => router.push({ pathname: '/plan/template-day', params: { templateId: tpl.template.id, weekday: String(wd) } })} />
                </Row>
                {items.length === 0 ? (
                  <T v="meta" tone="muted">
                    Vacío
                  </T>
                ) : null}
                {items.map((d) => (
                  <Press key={d.id} haptic={false} scale={0.985} onPress={() => router.push({ pathname: '/plan/template-day', params: { id: d.id, templateId: tpl.template.id, weekday: String(wd) } })} accessibilityRole="button" accessibilityLabel={`${d.title}. Editar`}>
                    <Row gap={space.sm} style={{ paddingVertical: 8 }}>
                      <SportGlyph sportId={d.sportId} size={38} />
                      <View style={{ flex: 1 }}>
                        <T v="bodyMedium">{d.title}</T>
                        <T v="meta" tone="muted">
                          {d.isRest ? 'Descanso' : [d.time, d.durationMin ? `${d.durationMin} min` : null].filter(Boolean).join(' · ') || 'Sin hora'}
                        </T>
                      </View>
                    </Row>
                  </Press>
                ))}
              </Card>
            );
          })}
        </View>
      ) : null}
    </Screen>
  );
}
