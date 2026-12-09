import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';
import { getSession, updateSession } from '../../db/repos/sessions';
import { parseDecimal } from '../../domain/format';
import type { TrainingSession } from '../../domain/types';
import { ScalePicker } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Field, Spacer } from '../../ui/primitives';
import { space } from '../../ui/theme/tokens';

/** Edit the common envelope of any session. Discipline data is edited in its own screen. */
export default function EditSession() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [s, setS] = useState<TrainingSession | null>(null);
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState('');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState('');
  const [rpe, setRpe] = useState<number | null>(null);
  const [feeling, setFeeling] = useState<number | null>(null);

  useEffect(() => {
    void getSession(id).then((x) => {
      if (!x) return;
      setS(x);
      setTitle(x.title);
      setMinutes(String(Math.round(x.durationSeconds / 60)));
      setNotes(x.notes);
      setTags(x.tags.join(', '));
      setRpe(x.rpe);
      setFeeling(x.feeling);
    });
  }, [id]);

  const save = async () => {
    const m = parseDecimal(minutes);
    if (m === null || m < 0 || m > 1440) return Alert.alert('Duración no válida', 'Introduce los minutos (0–1440).');
    await updateSession(id, { title: title.trim() || s?.title, durationSeconds: Math.round(m * 60), notes, tags: tags.split(',').map((t) => t.trim()).filter(Boolean), rpe, feeling });
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen header={<StackHeader title="Editar sesión" />}>
        <View style={{ gap: space.lg }}>
          <Field label="Título" value={title} onChangeText={setTitle} />
          <Field label="Duración" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" suffix="min" hint={s?.category === 'run' || s?.category === 'outdoor' ? 'La distancia y el ritmo salen del recorrido GPS y no se editan aquí.' : undefined} />
          <ScalePicker label="Esfuerzo percibido (RPE)" value={rpe} onChange={setRpe} max={10} />
          <ScalePicker label="Sensaciones" value={feeling} onChange={setFeeling} max={5} />
          <Field label="Notas" value={notes} onChangeText={setNotes} multiline style={{ minHeight: 80 }} />
          <Field label="Etiquetas" value={tags} onChangeText={setTags} autoCapitalize="none" />
        </View>
        <Spacer h={space.xl} />
        <Button label="Guardar cambios" size="lg" onPress={save} full />
      </Screen>
    </KeyboardAvoidingView>
  );
}
