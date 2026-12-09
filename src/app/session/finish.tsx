import { router, useLocalSearchParams } from 'expo-router';
import { Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { getGpsSummary, getPoints, saveRoute } from '../../db/repos/gps';
import { getSession, recordsForSession, strengthSummary, updateSession } from '../../db/repos/sessions';
import { fmtDurationWords, fmtKm, fmtPace, fmtVolume } from '../../domain/format';
import { simplify } from '../../domain/gps';
import { getSport } from '../../domain/sports';
import { useQuery } from '../../state/useQuery';
import { ScalePicker, SwitchRow } from '../../ui/controls';
import { Screen } from '../../ui/layout';
import { MarkBadge } from '../../ui/brand';
import { Button, Card, Field, Row, Spacer, Stat, T } from '../../ui/primitives';
import { Skeleton } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { space } from '../../ui/theme/tokens';
import { formatRecord } from '../../features/records';

/** Close a session: how it felt, notes, tags; for GPS, save the route as favourite. */
export default function FinishSession() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery(async () => {
    const s = await getSession(id);
    const gps = await getGpsSummary(id);
    const strength = s?.category === 'strength' ? await strengthSummary(id) : null;
    const records = await recordsForSession(id);
    return { s, gps, strength, records };
  }, [id], []);
  const [notes, setNotes] = useState('');
  const [rpe, setRpe] = useState<number | null>(null);
  const [feeling, setFeeling] = useState<number | null>(null);
  const [tags, setTags] = useState('');
  const [fav, setFav] = useState(false);
  const [routeName, setRouteName] = useState('');
  const [saving, setSaving] = useState(false);

  const s = q.data?.s;
  const save = async () => {
    if (!s) return;
    setSaving(true);
    await updateSession(id, {
      notes: [s.notes, notes].filter(Boolean).join('\n'),
      rpe,
      feeling,
      tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
    });
    if (fav && q.data?.gps) {
      const pts = await getPoints(id);
      await saveRoute({ name: routeName.trim() || s.title, sportId: s.sportId, distanceM: q.data.gps.activity.distanceM, points: simplify(pts.map((p) => [p.lat, p.lng] as [number, number]), 4), sourceSessionId: id });
    }
    router.replace({ pathname: '/session/[id]', params: { id } });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Row gap={12} style={{ marginTop: space.md, marginBottom: space.lg }}>
          <MarkBadge size={44} />
          <T v="label" tone="muted">Sesión guardada</T>
        </Row>
        {!s ? <Skeleton h={200} /> : null}
        {s ? (
          <>
            <T v="title">{s.title}</T>
            <T v="label" tone="muted" style={{ marginTop: 4 }}>{getSport(s.sportId).name} · {fmtDurationWords(s.durationSeconds)}</T>
            <Spacer h={space.lg} />
            <Card>
              <Row gap={space.lg} style={{ flexWrap: 'wrap' }}>
                {q.data?.strength ? (
                  <>
                    <Stat label="Volumen" value={fmtVolume(q.data.strength.volume)} size="m" />
                    <Stat label="Series" value={String(q.data.strength.sets)} size="m" />
                    <Stat label="Repeticiones" value={String(q.data.strength.reps)} size="m" />
                  </>
                ) : q.data?.gps ? (
                  <>
                    <Stat label="Distancia" value={fmtKm(q.data.gps.activity.distanceM)} unit="km" size="m" />
                    <Stat label="Ritmo medio" value={fmtPace(q.data.gps.activity.avgPaceSecPerKm)} unit="/km" size="m" />
                  </>
                ) : (
                  <Stat label="Duración" value={fmtDurationWords(s.durationSeconds)} size="m" />
                )}
              </Row>
            </Card>
            {q.data?.records.length ? (
              <>
                <Spacer />
                <Card tone="raised" style={{ gap: space.sm }}>
                  <Row gap={8}>
                    <Trophy size={18} color={c.accent} />
                    <T v="subheading">{q.data.records.length === 1 ? 'Nuevo récord personal' : `${q.data.records.length} récords personales`}</T>
                  </Row>
                  {q.data.records.map((r) => (
                    <Row key={r.id} justify="space-between">
                      <T v="label" tone="ink2" style={{ flex: 1 }}>{r.label}</T>
                      <T v="label" tabular>{formatRecord(r)}</T>
                    </Row>
                  ))}
                </Card>
              </>
            ) : null}
            <Spacer h={space.xl} />
            <View style={{ gap: space.lg }}>
              <ScalePicker label="Esfuerzo percibido (RPE)" value={rpe} onChange={setRpe} max={10} labels={['Muy fácil', 'Máximo']} />
              <ScalePicker label="Sensaciones" value={feeling} onChange={setFeeling} max={5} labels={['Mal', 'Excelentes']} />
              <Field label="Notas" value={notes} onChangeText={setNotes} multiline placeholder="Técnica, molestias, contexto…" style={{ minHeight: 80 }} />
              <Field label="Etiquetas" value={tags} onChangeText={setTags} placeholder="Separadas por comas: series, competición" autoCapitalize="none" />
            </View>
            {q.data?.gps && q.data.gps.activity.distanceM > 100 ? (
              <>
                <Spacer />
                <Card pad={space.md}>
                  <SwitchRow title="Guardar como ruta favorita" body="La ruta se guarda solo en este iPhone" value={fav} onChange={setFav} />
                  {fav ? <Field label="Nombre de la ruta" value={routeName} onChangeText={setRouteName} placeholder={s.title} /> : null}
                </Card>
              </>
            ) : null}
            <Spacer h={space.xl} />
            <Button label="Guardar y ver resumen" size="lg" onPress={save} loading={saving} full />
          </>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
