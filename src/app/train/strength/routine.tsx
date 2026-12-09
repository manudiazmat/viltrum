import { router, useLocalSearchParams } from 'expo-router';
import { ArrowDown, ArrowUp, Link2, Plus, Trash } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { archiveRoutine, duplicateRoutine, exerciseMap, getRoutine, saveRoutine } from '../../../db/repos/library';
import type { Exercise, RoutineExercise } from '../../../domain/types';
import { fmtDuration } from '../../../domain/format';
import { startActivity } from '../../../features/start';
import { awaitExercisePick } from '../../../state/picker';
import { Stepper } from '../../../ui/controls';
import { Screen, StackHeader } from '../../../ui/layout';
import { Button, Card, Field, IconButton, Row, SectionHeader, Spacer, T } from '../../../ui/primitives';
import { useTheme } from '../../../ui/theme/ThemeProvider';
import { space } from '../../../ui/theme/tokens';

type Item = Omit<RoutineExercise, 'id' | 'routineId'> & { key: string };
let keySeq = 0;

export default function RoutineEditor() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [ex, setEx] = useState<Map<string, Exercise>>(new Map());
  const [open, setOpen] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    void exerciseMap().then(setEx);
    if (!id) return;
    void getRoutine(id).then((r) => {
      if (!r) return;
      setName(r.routine.name);
      setDescription(r.routine.description);
      setItems(r.items.map((i) => ({ ...i, key: `k${keySeq++}` })));
    });
  }, [id]);

  const change = (key: string, patch: Partial<Item>) => {
    setDirty(true);
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  };
  const move = (idx: number, d: -1 | 1) => {
    setDirty(true);
    setItems((list) => {
      const n = [...list];
      const j = idx + d;
      if (j < 0 || j >= n.length) return list;
      [n[idx], n[j]] = [n[j], n[idx]];
      return n;
    });
  };
  const add = () => {
    awaitExercisePick(async (exerciseId) => {
      const m = await exerciseMap();
      setEx(m);
      const e = m.get(exerciseId);
      const compound = e?.mechanics === 'compound';
      setDirty(true);
      setItems((list) => [...list, { key: `k${keySeq++}`, exerciseId, position: list.length, sets: 3, repMin: e?.timed ? 30 : compound ? 6 : 10, repMax: e?.timed ? 45 : compound ? 10 : 15, targetRir: compound ? 2 : 1.5, restSeconds: compound ? 150 : 90, supersetGroup: null, notes: '' }]);
    });
    router.push({ pathname: '/train/exercises', params: { pick: '1' } });
  };
  const toggleSuperset = (idx: number) => {
    setDirty(true);
    setItems((list) => {
      const n = [...list];
      const cur = n[idx];
      const next = n[idx + 1];
      if (!next) return list;
      if (cur.supersetGroup && cur.supersetGroup === next.supersetGroup) {
        n[idx + 1] = { ...next, supersetGroup: null };
        if (!n.some((x, i) => i !== idx && x.supersetGroup === cur.supersetGroup)) n[idx] = { ...cur, supersetGroup: null };
      } else {
        const g = cur.supersetGroup ?? String.fromCharCode(65 + (new Set(n.map((x) => x.supersetGroup).filter(Boolean)).size % 26));
        n[idx] = { ...cur, supersetGroup: g };
        n[idx + 1] = { ...next, supersetGroup: g };
      }
      return n;
    });
  };

  const save = async (andStart = false) => {
    if (!name.trim()) return Alert.alert('Falta el nombre', 'Ponle nombre a la rutina.');
    if (!items.length) return Alert.alert('Rutina vacía', 'Añade al menos un ejercicio.');
    for (const i of items) if (i.repMin > i.repMax) return Alert.alert('Rango no válido', `${ex.get(i.exerciseId)?.name}: el mínimo no puede superar al máximo.`);
    const rid = await saveRoutine({ id, name, description }, items.map((i, position) => ({ ...i, position })));
    setDirty(false);
    if (andStart) void startActivity('strength', { routineId: rid, title: name });
    else router.back();
  };

  return (
    <Screen header={<StackHeader title={id ? 'Editar rutina' : 'Nueva rutina'} />}>
      <View style={{ gap: space.md }}>
        <Field label="Nombre" value={name} onChangeText={(t) => { setName(t); setDirty(true); }} placeholder="Ej.: Torso A" />
        <Field label="Descripción" value={description} onChangeText={(t) => { setDescription(t); setDirty(true); }} placeholder="Opcional" multiline />
      </View>
      <Spacer h={space.xl} />
      <SectionHeader title={`Ejercicios (${items.length})`} />
      <View style={{ gap: space.sm }}>
        {items.map((it, idx) => {
          const e = ex.get(it.exerciseId);
          const unit = e?.timed ? 's' : 'reps';
          const expanded = open === it.key;
          const linkedNext = !!it.supersetGroup && items[idx + 1]?.supersetGroup === it.supersetGroup;
          return (
            <View key={it.key}>
              <Card pad={space.md} style={{ gap: space.sm }}>
                <Row justify="space-between" align="flex-start">
                  <View style={{ flex: 1 }}>
                    <T v="subheading">{e?.name ?? 'Ejercicio'}</T>
                    <T v="meta" tone="muted">
                      {it.sets} × {it.repMin}–{it.repMax} {unit} · RIR {String(it.targetRir).replace('.', ',')} · descanso {Math.floor(it.restSeconds / 60)}:{String(it.restSeconds % 60).padStart(2, '0')}
                      {it.supersetGroup ? ` · superserie ${it.supersetGroup}` : ''}
                    </T>
                  </View>
                  <Button label={expanded ? 'Listo' : 'Editar'} variant="quiet" onPress={() => setOpen(expanded ? null : it.key)} />
                </Row>
                {expanded ? (
                  <View style={{ gap: space.md, paddingTop: space.xs }}>
                    <Stepper label="Series" value={it.sets} min={1} max={10} onChange={(v) => change(it.key, { sets: v })} />
                    <Row gap={space.md}>
                      <View style={{ flex: 1 }}>
                        <Stepper label={`Mínimo (${unit})`} value={it.repMin} min={1} max={300} step={e?.timed ? 5 : 1} onChange={(v) => change(it.key, { repMin: v })} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Stepper label={`Máximo (${unit})`} value={it.repMax} min={1} max={300} step={e?.timed ? 5 : 1} onChange={(v) => change(it.key, { repMax: v })} />
                      </View>
                    </Row>
                    <Row gap={space.md}>
                      <View style={{ flex: 1 }}>
                        <Stepper label="RIR objetivo" value={it.targetRir} min={0} max={5} step={0.5} decimals={1} onChange={(v) => change(it.key, { targetRir: v })} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Stepper label="Descanso" value={it.restSeconds} min={0} max={600} step={15} unit="s" format={fmtDuration} onChange={(v) => change(it.key, { restSeconds: v })} />
                      </View>
                    </Row>
                    <Field label="Notas" value={it.notes} onChangeText={(t) => change(it.key, { notes: t })} placeholder="Agarre, tempo, ajustes de la máquina…" />
                    <Row gap={space.xs}>
                      <IconButton label="Subir" icon={<ArrowUp size={18} color={c.ink} />} onPress={() => move(idx, -1)} disabled={idx === 0} />
                      <IconButton label="Bajar" icon={<ArrowDown size={18} color={c.ink} />} onPress={() => move(idx, 1)} disabled={idx === items.length - 1} />
                      <View style={{ flex: 1 }} />
                      <IconButton label="Quitar ejercicio" icon={<Trash size={18} color={c.danger} />} onPress={() => { setDirty(true); setItems((l) => l.filter((x) => x.key !== it.key)); }} />
                    </Row>
                  </View>
                ) : null}
              </Card>
              {idx < items.length - 1 ? (
                <Row justify="center" style={{ marginTop: space.xs }}>
                  <Button label={linkedNext ? 'Superserie: separar' : 'Unir en superserie'} variant="ghost" icon={<Link2 size={16} color={linkedNext ? c.accent : c.muted} />} onPress={() => toggleSuperset(idx)} />
                </Row>
              ) : null}
            </View>
          );
        })}
      </View>
      <Spacer />
      <Button label="Añadir ejercicio" variant="secondary" icon={<Plus size={18} color={c.ink} />} onPress={add} full />
      <Spacer h={space.xl} />
      <Button label="Guardar" size="lg" onPress={() => save(false)} full disabled={!dirty && !!id} />
      <Button label="Guardar y empezar" variant="quiet" size="lg" onPress={() => save(true)} full style={{ marginTop: space.sm }} />
      {id ? (
        <Row gap={space.xs} style={{ marginTop: space.lg }}>
          <Button label="Duplicar" variant="ghost" onPress={async () => { const nid = await duplicateRoutine(id); if (nid) router.replace({ pathname: '/train/strength/routine', params: { id: nid } }); }} />
          <Button label="Archivar" variant="ghost" onPress={() => Alert.alert('Archivar rutina', 'Desaparecerá de la lista. Las sesiones registradas con ella se conservan.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Archivar', style: 'destructive', onPress: async () => { await archiveRoutine(id); router.back(); } }])} />
        </Row>
      ) : null}
    </Screen>
  );
}
