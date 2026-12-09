import { Pause, Play, RotateCcw } from 'lucide-react-native';
import { View } from 'react-native';
import { fmtDuration } from '../domain/format';
import { Card, IconButton, Press, Row, T } from './primitives';
import { useTheme } from './theme/ThemeProvider';
import { neu, space } from './theme/tokens';

/** Session stopwatch for log-style activities: start, pause, reset. */
export function StopwatchCard({ seconds, running, started, onStart, onToggle, onReset, hint }: { seconds: number; running: boolean; started: boolean; onStart: () => void; onToggle: () => void; onReset: () => void; hint: string }) {
  const { c } = useTheme();
  return (
    <Card>
      <Row justify="space-between">
        <View>
          <T v="meta" tone="muted">{started ? (running ? 'En marcha' : 'En pausa') : 'Cronómetro'}</T>
          <T v="figureL">{fmtDuration(seconds, true)}</T>
        </View>
        <Row gap={space.xs}>
          {started ? <IconButton label="Reiniciar cronómetro" icon={<RotateCcw size={18} color={c.ink} />} onPress={onReset} /> : null}
          <Press haptic="medium" onPress={started ? onToggle : onStart} accessibilityRole="button" accessibilityLabel={!started ? 'Iniciar cronómetro' : running ? 'Pausar' : 'Reanudar'} style={[{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' }, running ? neu(c, 'raised', 5) : { backgroundColor: c.accent, boxShadow: `-4px -4px 10px ${c.light}, 5px 5px 12px ${c.shade}` }]}>
            {running ? <Pause size={26} color={c.accent} fill={c.accent} /> : <Play size={26} color={c.onAccent} fill={c.onAccent} />}
          </Press>
        </Row>
      </Row>
      <T v="meta" tone="muted" style={{ marginTop: space.xs }}>{hint}</T>
    </Card>
  );
}
