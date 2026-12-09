import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { listCategories, saveExercise } from '../../db/repos/library';
import { useQuery } from '../../state/useQuery';
import { Segmented, SwitchRow } from '../../ui/controls';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Card, Chip, Divider, Field, Row, Spacer, T } from '../../ui/primitives';
import { space } from '../../ui/theme/tokens';

export default function ExerciseEdit() {
  const cats = useQuery(listCategories, [], ['exercises']);
  const [name, setName] = useState('');
  const [group, setGroup] = useState('chest');
  const [equipment, setEquipment] = useState('');
  const [mechanics, setMechanics] = useState<'compound' | 'isolation'>('isolation');
  const [bw, setBw] = useState(false);
  const [uni, setUni] = useState(false);
  const [assisted, setAssisted] = useState(false);
  const [timed, setTimed] = useState(false);
  const [notes, setNotes] = useState('');

  const save = async () => {
    if (!name.trim()) return Alert.alert('Falta el nombre', 'Escribe el nombre del ejercicio.');
    await saveExercise({ name, muscleGroup: group, equipment, mechanics, bodyweight: bw, unilateral: uni, assisted, timed, notes, custom: true, archived: false });
    router.back();
  };

  return (
    <Screen header={<StackHeader title="Nuevo ejercicio" />}>
      <View style={{ gap: space.md }}>
        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej.: Remo en T" />
        <Field label="Material" value={equipment} onChangeText={setEquipment} placeholder="Barra, polea, máquina…" />
      </View>
      <Spacer h={space.lg} />
      <T v="subheading" style={{ marginBottom: space.xs }}>Grupo muscular</T>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {(cats.data ?? []).map((c) => (
          <Chip key={c.id} label={c.name} selected={group === c.id} onPress={() => setGroup(c.id)} />
        ))}
      </Row>
      <Spacer h={space.lg} />
      <Segmented options={[{ key: 'compound', label: 'Compuesto' }, { key: 'isolation', label: 'Aislamiento' }]} value={mechanics} onChange={setMechanics} />
      <T v="meta" tone="muted" style={{ marginTop: 6 }}>Define el RIR de referencia (compuesto ≈ 2, aislamiento 1–2) y el incremento de carga sugerido.</T>
      <Spacer />
      <Card pad={space.md}>
        <SwitchRow title="Peso corporal" body="El peso añadido se registra como lastre" value={bw} onChange={setBw} />
        <Divider />
        <SwitchRow title="Asistido en máquina" body="Se registra la asistencia en kg" value={assisted} onChange={setAssisted} />
        <Divider />
        <SwitchRow title="Unilateral" body="Repeticiones por lado" value={uni} onChange={setUni} />
        <Divider />
        <SwitchRow title="Por tiempo" body="Segundos en lugar de repeticiones" value={timed} onChange={setTimed} />
      </Card>
      <Spacer />
      <Field label="Notas técnicas" value={notes} onChangeText={setNotes} multiline style={{ minHeight: 64 }} />
      <Spacer h={space.xl} />
      <Button label="Guardar ejercicio" size="lg" onPress={save} full />
    </Screen>
  );
}
