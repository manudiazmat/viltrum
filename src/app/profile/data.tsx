import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { storageSummary } from '../../db/repos/core';
import { fmtNumber } from '../../domain/format';
import { applyBackup, exportBackup, pickBackup, wipeAllData, type ImportPreview } from '../../services/backup';
import { useQuery } from '../../state/useQuery';
import { SwitchRow } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Card, Divider, Row, SectionHeader, Spacer, T } from '../../ui/primitives';
import { ErrorState, OfflineNote, Skeleton, SuccessNote } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { space } from '../../ui/theme/tokens';

const TABLE_LABEL: Record<string, string> = {
  training_sessions: 'Sesiones',
  training_sets: 'Series',
  gps_points: 'Puntos GPS',
  planned_activities: 'Actividades planificadas',
  body_measurements: 'Medidas corporales',
  progress_photos: 'Fotos de progreso',
  routes: 'Rutas favoritas',
  exercises: 'Ejercicios',
  workout_routines: 'Rutinas',
  goals: 'Objetivos',
};

export default function DataScreen() {
  const { c } = useTheme();
  const storage = useQuery(storageSummary, [], ['all', 'sessions', 'gps', 'body']);
  const [photos, setPhotos] = useState(false);
  const [busy, setBusy] = useState<'export' | 'import' | 'apply' | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const doExport = async () => {
    setBusy('export');
    try {
      const r = await exportBackup(photos);
      setDone(`Copia creada (${fmtNumber(r.bytes / 1024, 0)} KB).`);
    } catch (e) {
      Alert.alert('No se pudo exportar', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const doPick = async () => {
    setBusy('import');
    setDone(null);
    try {
      setPreview(await pickBackup());
    } catch (e) {
      Alert.alert('No se pudo leer el archivo', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const doApply = async () => {
    if (!preview) return;
    setBusy('apply');
    try {
      const r = await applyBackup(preview);
      setPreview(null);
      setDone(`Importación completada: ${fmtNumber(r.rows)} registros combinados${r.photos ? `, ${r.photos} fotos` : ''}. No se han creado duplicados.`);
    } catch (e) {
      Alert.alert('Importación cancelada', `No se ha cambiado nada. ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const doWipe = () =>
    Alert.alert('Borrar todos los datos', 'Se eliminarán sesiones, rutas, medidas, fotos y planificación de este iPhone. Esta acción no se puede deshacer. Exporta antes una copia si la necesitas.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar todo',
        style: 'destructive',
        onPress: () =>
          Alert.alert('¿Seguro?', 'Última confirmación.', [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Borrar',
              style: 'destructive',
              onPress: async () => {
                await wipeAllData();
                router.replace('/welcome');
              },
            },
          ]),
      },
    ]);

  const s = storage.data;
  return (
    <Screen header={<StackHeader title="Datos" />}>
      <OfflineNote />
      <Spacer h={space.sm} />
      {done ? <SuccessNote text={done} /> : null}
      {done ? <Spacer h={space.md} /> : null}

      <SectionHeader title="Almacenamiento" />
      {storage.error ? <ErrorState error={storage.error} onRetry={storage.reload} /> : null}
      {s ? (
        <Card style={{ gap: 10 }}>
          <Row justify="space-between">
            <T v="label" tone="ink2">Base de datos</T>
            <T v="label" tabular>{fmtNumber(s.bytes / 1024 / 1024, 1)} MB</T>
          </Row>
          <Divider />
          {[
            ['Sesiones completadas', s.sessions],
            ['Series registradas', s.sets],
            ['Puntos GPS', s.gpsPoints],
            ['Rutas favoritas', s.routes],
            ['Medidas corporales', s.measurements],
            ['Fotos de progreso', s.photos],
          ].map(([k, v]) => (
            <Row key={String(k)} justify="space-between">
              <T v="label" tone="ink2">{k}</T>
              <T v="label" tabular>{fmtNumber(Number(v))}</T>
            </Row>
          ))}
        </Card>
      ) : !storage.error ? (
        <Skeleton h={240} />
      ) : null}

      <Spacer h={space.xl} />
      <SectionHeader title="Exportar copia" />
      <Card style={{ gap: space.sm }}>
        <T v="body" tone="ink2">
          Genera un archivo JSON con todo tu historial. Tú decides dónde guardarlo (Archivos, iCloud Drive, AirDrop). VILTRUM no lo envía a ningún sitio.
        </T>
        <SwitchRow title="Incluir fotos de progreso" body="El archivo será más grande. Las fotos son privadas: guárdalo en un lugar seguro." value={photos} onChange={setPhotos} />
        <Button label="Exportar copia" onPress={doExport} loading={busy === 'export'} style={{ alignSelf: 'flex-start' }} />
      </Card>

      <Spacer h={space.xl} />
      <SectionHeader title="Importar copia" />
      <Card style={{ gap: space.sm }}>
        <T v="body" tone="ink2">
          Se valida el archivo antes de tocar nada. Los registros se combinan por identificador: importar dos veces la misma copia no duplica datos.
        </T>
        <Button label="Elegir archivo" variant="secondary" onPress={doPick} loading={busy === 'import'} style={{ alignSelf: 'flex-start' }} />
        {preview ? (
          <View style={{ gap: space.sm, marginTop: space.sm }}>
            <Divider />
            <T v="subheading">{preview.fileName}</T>
            {preview.validation.ok ? (
              <>
                <T v="label" tone="positive">Archivo válido</T>
                {Object.entries(preview.validation.counts)
                  .filter(([k, n]) => TABLE_LABEL[k] && Number(n) > 0)
                  .map(([k, n]) => (
                    <Row key={k} justify="space-between">
                      <T v="meta" tone="ink2">{TABLE_LABEL[k]}</T>
                      <T v="meta" tabular>{fmtNumber(Number(n))}</T>
                    </Row>
                  ))}
                {preview.validation.warnings.map((w) => (
                  <T key={w} v="meta" tone="warning">{w}</T>
                ))}
                <Row gap={space.xs}>
                  <Button label="Importar" onPress={doApply} loading={busy === 'apply'} />
                  <Button label="Cancelar" variant="ghost" onPress={() => setPreview(null)} />
                </Row>
              </>
            ) : (
              <>
                <T v="label" tone="danger">No se puede importar</T>
                {preview.validation.errors.map((e) => (
                  <T key={e} v="meta" tone="ink2">· {e}</T>
                ))}
              </>
            )}
          </View>
        ) : null}
      </Card>

      <Spacer h={space.xl} />
      <SectionHeader title="Borrar datos" />
      <Card style={{ gap: space.sm }}>
        <T v="body" tone="ink2">Elimina todo lo guardado en este iPhone y vuelve a la configuración inicial.</T>
        <Button label="Borrar todos los datos" variant="danger" onPress={doWipe} style={{ alignSelf: 'flex-start' }} />
      </Card>
      <T v="micro" tone="muted" style={{ marginTop: space.md }} color={c.muted}>
        Las copias son archivos JSON sin cifrar; protégelas como cualquier documento personal.
      </T>
    </Screen>
  );
}
