import { Bot, Check, RotateCcw, Send, Trash2, Wand2, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { applyProposal, askCoachAndSave, clearCoach, listCoachMessages, listProposals, rejectProposal, retryLast, type CoachMessage, type CoachProposal } from '../../services/coach';
import { useSocial } from '../../state/social';
import { useQuery } from '../../state/useQuery';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Chip, IconButton, Row, T } from '../../ui/primitives';
import { EmptyState } from '../../ui/states';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { neu, radius, space, type } from '../../ui/theme/tokens';
import { router } from 'expo-router';

const STARTERS = ['¿Cómo voy esta semana?', 'Mueve la sesión de hoy a mañana', 'Hazme una rutina de pierna de 45 min', 'Apunta 30 min de carrera suave hoy'];

export default function CoachScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const status = useSocial((s) => s.status);
  const q = useQuery(() => listCoachMessages(), [], ['coach']);
  const props = useQuery(() => listProposals(), [], ['coach']);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const list = useRef<FlatList<CoachMessage>>(null);

  const messages = q.data ?? [];
  const pending = messages.length > 0 && messages[messages.length - 1].role === 'user';

  const ask = async (question: string) => {
    const body = question.trim();
    if (!body || busy) return;
    setBusy(true);
    setFailed(null);
    setText('');
    try {
      await askCoachAndSave(body);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      q.reload();
    }
  };

  const retry = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await retryLast();
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      q.reload();
    }
  };

  const clear = () =>
    Alert.alert('Borrar la conversación', 'Se borra del dispositivo. El entrenador no guarda nada entre preguntas.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => void clearCoach() },
    ]);

  if (status !== 'ready') {
    return (
      <Screen header={<StackHeader title="Entrenador IA" />}>
        <EmptyState
          icon={<Bot size={22} color={c.accent} />}
          title="Primero, tu perfil"
          body={status === 'off' ? 'El entrenador necesita el servidor de Social, que no está activado en esta versión.' : 'El entrenador usa tu perfil social para controlar el límite diario de preguntas. Créalo en un momento.'}
          action={status === 'off' ? undefined : 'Crear mi perfil'}
          onAction={() => router.replace('/social/profile')}
        />
      </Screen>
    );
  }

  const header = (
    <View style={{ paddingHorizontal: space.margin }}>
      <StackHeader title="Entrenador IA" right={messages.length ? <IconButton label="Borrar la conversación" icon={<Trash2 size={18} color={c.ink2} />} onPress={clear} /> : null} />
    </View>
  );

  return (
    <Screen scroll={false} header={header}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top}>
        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(m) => m.id}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          contentContainerStyle={{ paddingHorizontal: space.margin, paddingVertical: space.md, gap: space.sm, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          ListEmptyComponent={
            <View style={{ gap: space.md, paddingTop: space.lg }}>
              <Row gap={space.sm}>
                <Bot size={24} color={c.accent} />
                <T v="subheading">Pregúntame sobre tu entrenamiento</T>
              </Row>
              <T v="body" tone="ink2">
                Conozco tus entrenamientos, tu plan, tus rutinas, tus objetivos y tu racha. Puedo proponerte cambios (mover sesiones, crear rutinas, apuntar entrenos…) y tú decides si se aplican. No sustituyo a un médico ni a un fisio: si algo duele de verdad, para y consulta.
              </T>
              <T v="meta" tone="muted">
                Al preguntar, un resumen de tus entrenamientos (fechas, tipo, duración, distancia, volumen, series, esfuerzo y notas), tu plan, tus rutinas y tus objetivos se envía a Claude, de Anthropic, a través del servidor de la app. La conversación solo se guarda en este dispositivo.
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
                {STARTERS.map((s) => (
                  <Chip key={s} label={s} onPress={() => void ask(s)} />
                ))}
              </View>
            </View>
          }
          renderItem={({ item }) => <CoachTurn m={item} proposals={props.data ?? {}} />}
          ListFooterComponent={
            busy ? (
              <Row gap={space.xs} style={{ marginTop: space.sm }}>
                <ActivityIndicator color={c.muted} />
                <T v="meta" tone="muted">
                  Pensando…
                </T>
              </Row>
            ) : failed || (pending && !busy) ? (
              <View style={{ gap: space.xs, marginTop: space.sm }}>
                <T v="meta" tone="danger">
                  {failed ?? 'Esta pregunta se quedó sin respuesta.'}
                </T>
                <Button label="Reintentar" variant="quiet" icon={<RotateCcw size={16} color={c.ink} />} onPress={retry} style={{ alignSelf: 'flex-start' }} />
              </View>
            ) : undefined
          }
        />

        <Row gap={space.xs} align="flex-end" style={{ paddingHorizontal: space.margin, paddingTop: space.xs, paddingBottom: Math.max(insets.bottom, space.sm) }}>
          <View style={[{ flex: 1, borderRadius: radius.md, paddingHorizontal: 16, minHeight: 48, justifyContent: 'center' }, neu(c, 'inset', 4)]}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Pregunta al entrenador"
              placeholderTextColor={c.muted}
              selectionColor={c.accent}
              multiline
              maxLength={2000}
              editable={!busy && !pending}
              accessibilityLabel="Pregunta al entrenador"
              style={[{ color: c.ink, fontFamily: type.body.fontFamily, fontSize: 16, paddingVertical: 12, maxHeight: 120, outlineStyle: 'none' } as object]}
              onKeyPress={(e) => {
                const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
                if (Platform.OS === 'web' && ev.key === 'Enter' && !ev.shiftKey) {
                  (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                  void ask(text);
                }
              }}
            />
          </View>
          <IconButton label="Enviar pregunta" tone="accent" size={48} icon={<Send size={20} color={c.onAccent} />} onPress={() => void ask(text)} disabled={!text.trim() || busy || pending} />
        </Row>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function CoachTurn({ m, proposals }: { m: CoachMessage; proposals: Record<string, CoachProposal> }) {
  const uses = (m.blocks ?? []).filter((b): b is Extract<NonNullable<CoachMessage['blocks']>[number], { type: 'tool_use' }> => b.type === 'tool_use');
  return (
    <View style={{ gap: space.xs }}>
      {m.content ? <CoachBubble mine={m.role === 'user'} text={m.content} /> : null}
      {uses.map((u) => (proposals[u.id] ? <ProposalCard key={u.id} p={proposals[u.id]} /> : null))}
    </View>
  );
}

function CoachBubble({ mine, text }: { mine: boolean; text: string }) {
  const { c } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${mine ? 'Tú' : 'Entrenador'}: ${text}`}
      style={[
        { maxWidth: mine ? '82%' : '94%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, alignSelf: mine ? 'flex-end' : 'flex-start' },
        mine ? { backgroundColor: c.accent, borderBottomRightRadius: 6 } : [neu(c, 'raised', 3), { borderBottomLeftRadius: 6 }],
      ]}
    >
      <T v="body" color={mine ? c.onAccent : c.ink} selectable>
        {text}
      </T>
    </View>
  );
}

/** A change the coach proposes. Nothing happens until «Aplicar». */
function ProposalCard({ p }: { p: CoachProposal }) {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const state =
    p.status === 'applied'
      ? { icon: <Check size={16} color={c.accent} strokeWidth={3} />, text: 'Aplicado', tone: c.accent }
      : p.status === 'rejected'
        ? { icon: <X size={16} color={c.muted} />, text: 'Descartado', tone: c.muted }
        : p.status === 'failed' || p.status === 'invalid'
          ? { icon: <X size={16} color={c.danger} />, text: `No se pudo: ${p.result ?? ''}`, tone: c.danger }
          : null;
  return (
    <View style={[{ alignSelf: 'stretch', borderRadius: radius.md, padding: space.md, gap: space.sm }, neu(c, p.status === 'pending' ? 'raised' : 'inset', p.status === 'pending' ? 4 : 3)]} accessible={p.status !== 'pending'} accessibilityLabel={`Propuesta: ${p.summary}${state ? `. ${state.text}` : ''}`}>
      <Row gap={space.xs} align="flex-start">
        <Wand2 size={18} color={p.status === 'pending' ? c.accent : c.muted} />
        <T v="label" tone={p.status === 'pending' ? 'ink' : 'ink2'} style={{ flex: 1 }}>
          {p.summary}
        </T>
      </Row>
      {p.status === 'pending' ? (
        <Row gap={space.xs}>
          <Button
            label="Aplicar"
            loading={busy}
            onPress={async () => {
              setBusy(true);
              await applyProposal(p.toolUseId);
              setBusy(false);
            }}
            style={{ flex: 1 }}
          />
          <Button label="Descartar" variant="ghost" disabled={busy} onPress={() => void rejectProposal(p.toolUseId)} />
        </Row>
      ) : state ? (
        <Row gap={6}>
          {state.icon}
          <T v="meta" color={state.tone} style={{ flex: 1 }}>
            {state.text}
          </T>
        </Row>
      ) : null}
    </View>
  );
}
