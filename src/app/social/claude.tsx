import { Check, Clock, Link2, RefreshCw, Share2, X } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Platform, Share, View } from 'react-native';
import { shortTime } from '../../domain/chatTime';
import { applyPendingCommands, disableConnector, enableConnector, getConnectorUrl, lastUploadAt, recentCommands, regenerateLink, uploadSnapshot } from '../../features/claudeConnector';
import { useApp } from '../../state/app';
import { useSocial } from '../../state/social';
import { useQuery } from '../../state/useQuery';
import { SwitchRow } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Card, Divider, Row, SectionHeader, Spacer, T } from '../../ui/primitives';
import { EmptyState, ErrorState } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { neu, radius, space } from '../../ui/theme/tokens';
import { router } from 'expo-router';

const ACTION_LABEL: Record<string, string> = {
  plan_add: 'Planificar',
  plan_update: 'Cambiar el plan',
  plan_delete: 'Quitar del plan',
  plan_mark_rest: 'Pasar a descanso',
  template_set_day: 'Plantilla semanal',
  template_delete_day: 'Plantilla semanal',
  template_apply_week: 'Aplicar plantilla',
  session_log: 'Registrar entreno',
  session_update: 'Corregir entreno',
  session_delete: 'Borrar entreno',
  routine_save: 'Rutina',
  routine_delete: 'Archivar rutina',
  exercise_create: 'Nuevo ejercicio',
  goal_save: 'Objetivo',
  goal_delete: 'Borrar objetivo',
  profile_update: 'Perfil',
  body_weight_log: 'Peso',
};

export default function ClaudeConnector() {
  const { c } = useTheme();
  const status = useSocial((s) => s.status);
  const on = useApp((s) => s.settings.claudeConnector);
  const url = useQuery(() => getConnectorUrl(), [on], ['claude', 'settings']);
  const cmds = useQuery(() => (on ? recentCommands() : Promise.resolve([])), [on], ['claude']);
  const [busy, setBusy] = useState<null | 'toggle' | 'sync' | 'link'>(null);
  const [error, setError] = useState<string | null>(null);

  if (status !== 'ready') {
    return (
      <Screen header={<StackHeader title="App de Claude" />}>
        <EmptyState title="Primero, tu perfil" body={status === 'off' ? 'El conector necesita el servidor de Social, que no está activado en esta versión.' : 'El conector va ligado a tu perfil social. Créalo en un momento.'} action={status === 'off' ? undefined : 'Crear mi perfil'} onAction={() => router.replace('/social/profile')} />
      </Screen>
    );
  }

  const run = async (kind: 'toggle' | 'sync' | 'link', fn: () => Promise<unknown>) => {
    setBusy(kind);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const toggle = (v: boolean) => {
    if (v) return void run('toggle', enableConnector);
    Alert.alert('Desconectar la app de Claude', 'Se borra del servidor el resumen de tus entrenamientos y el enlace deja de funcionar. En Claude, quita también el conector VILTRUM.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Desconectar', style: 'destructive', onPress: () => void run('toggle', disableConnector) },
    ]);
  };

  const share = async () => {
    if (!url.data) return;
    try {
      if (Platform.OS === 'web') {
        await navigator.clipboard?.writeText(url.data);
        Alert.alert('Enlace copiado', 'Pégalo en Claude › Ajustes › Conectores › Añadir conector personalizado.');
      } else await Share.share({ message: url.data });
    } catch {
      Alert.alert('Enlace del conector', url.data);
    }
  };

  const newLink = () =>
    Alert.alert('Generar un enlace nuevo', 'El enlace actual dejará de funcionar. Tendrás que quitar el conector en Claude y añadirlo otra vez con el nuevo.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Generar', onPress: () => void run('link', regenerateLink) },
    ]);

  const uploaded = lastUploadAt();

  return (
    <Screen header={<StackHeader title="App de Claude" />}>
      <Card style={{ gap: space.sm }}>
        <T v="subheading">Habla con Claude sobre tus entrenamientos</T>
        <T v="body" tone="ink2">
          Con el conector, desde la app de Claude (móvil, web u ordenador) puedes preguntar por tu plan, tus sesiones o tus rutinas y pedirle cambios: «muéveme la pierna al jueves», «apunta 40 minutos de saco hoy».
        </T>
        <T v="meta" tone="muted">
          Los cambios se aplican en este iPhone: al momento si VILTRUM está abierta y, si no, la próxima vez que la abras. Claude te pide permiso antes de usar cada herramienta del conector.
        </T>
      </Card>

      <Spacer h={space.lg} />
      <Card pad={space.md}>
        <SwitchRow title="Conectar con la app de Claude" body="Sube a tu servidor un resumen de tus entrenamientos (sin rutas GPS ni fotos)" value={on} onChange={toggle} />
        {busy === 'toggle' ? (
          <T v="meta" tone="muted" style={{ paddingBottom: space.sm }}>
            Un momento…
          </T>
        ) : null}
      </Card>
      {error ? (
        <>
          <Spacer h={space.md} />
          <ErrorState error={error} />
        </>
      ) : null}

      {on ? (
        <>
          <Spacer h={space.xl} />
          <SectionHeader title="1. Copia tu enlace" />
          <Card style={{ gap: space.md }}>
            {url.data ? (
              <View style={[{ borderRadius: radius.md, padding: space.md }, neu(c, 'inset', 3)]}>
                <T v="meta" selectable numberOfLines={3} style={{ fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) }}>
                  {url.data}
                </T>
              </View>
            ) : (
              <T v="body" tone="ink2">
                Este dispositivo no tiene el enlace guardado. Genera uno nuevo.
              </T>
            )}
            {url.data ? <Button label={Platform.OS === 'web' ? 'Copiar enlace' : 'Compartir enlace'} icon={<Share2 size={18} color={c.onAccent} />} onPress={share} full /> : null}
            <Button label="Generar un enlace nuevo" variant="ghost" icon={<RefreshCw size={16} color={c.ink2} />} onPress={newLink} loading={busy === 'link'} style={{ alignSelf: 'center' }} />
            <T v="meta" tone="muted">
              Es personal: quien lo tenga puede ver y cambiar tus entrenamientos a través de Claude. No lo compartas; si se filtra, genera uno nuevo.
            </T>
          </Card>

          <Spacer h={space.xl} />
          <SectionHeader title="2. Añádelo en Claude" />
          <Card style={{ gap: space.sm }}>
            {[
              'Abre claude.ai en el navegador (o la app de Claude del ordenador). Los conectores nuevos no se pueden añadir desde el móvil.',
              'Ajustes › Conectores › Añadir conector personalizado.',
              'Nombre: VILTRUM. URL: pega tu enlace. Pulsa Añadir.',
              'Listo: aparece también en la app de Claude del móvil. Prueba «¿Qué tengo esta semana en VILTRUM?».',
            ].map((t, i) => (
              <Row key={i} gap={space.sm} align="flex-start">
                <View style={[{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, neu(c, 'inset', 2)]}>
                  <T v="micro" tone="ink2">
                    {i + 1}
                  </T>
                </View>
                <T v="body" tone="ink2" style={{ flex: 1 }}>
                  {t}
                </T>
              </Row>
            ))}
          </Card>

          <Spacer h={space.xl} />
          <SectionHeader title="Sincronización" />
          <Card pad={space.md} style={{ gap: space.sm }}>
            <Row gap={space.sm}>
              <Link2 size={18} color={c.ink2} />
              <T v="body" tone="ink2" style={{ flex: 1 }}>
                {uploaded ? `Resumen enviado a las ${new Date(uploaded).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}. Se actualiza solo cuando cambias algo.` : 'Se envía al abrir la app y cada vez que cambias algo.'}
              </T>
            </Row>
            <Button
              label="Enviar y aplicar ahora"
              variant="quiet"
              loading={busy === 'sync'}
              onPress={() =>
                void run('sync', async () => {
                  await applyPendingCommands();
                  await uploadSnapshot();
                })
              }
              style={{ alignSelf: 'flex-start' }}
            />
          </Card>

          <Spacer h={space.xl} />
          <SectionHeader title="Cambios pedidos desde Claude" />
          {cmds.error ? (
            <ErrorState error={cmds.error} onRetry={cmds.reload} />
          ) : !cmds.data?.length ? (
            <Card>
              <T v="body" tone="ink2">
                Aún no hay ninguno. Cuando Claude cambie algo, lo verás aquí.
              </T>
            </Card>
          ) : (
            <Card pad={space.sm} style={{ paddingHorizontal: space.md }}>
              {cmds.data.map((cm, i) => (
                <View key={cm.id}>
                  {i > 0 ? <Divider /> : null}
                  <Row gap={space.sm} align="flex-start" style={{ paddingVertical: space.sm }}>
                    {cm.status === 'applied' ? <Check size={18} color={c.accent} strokeWidth={3} /> : cm.status === 'failed' ? <X size={18} color={c.danger} /> : <Clock size={18} color={c.muted} />}
                    <View style={{ flex: 1 }}>
                      <Row justify="space-between">
                        <T v="label">{ACTION_LABEL[cm.action] ?? cm.action}</T>
                        <T v="micro" tone="muted">
                          {shortTime(cm.createdAt)}
                        </T>
                      </Row>
                      <T v="meta" tone={cm.status === 'failed' ? 'danger' : 'muted'}>
                        {cm.status === 'pending' ? 'Pendiente de aplicar' : (cm.result ?? '').replace(/^Hecho\.\s*/, '').replace(/\s*\(id [^)]+\)$/, '')}
                      </T>
                    </View>
                  </Row>
                </View>
              ))}
            </Card>
          )}
        </>
      ) : null}
    </Screen>
  );
}
