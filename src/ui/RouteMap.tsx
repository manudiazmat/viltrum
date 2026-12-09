import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Marker, Polyline, type LatLng } from 'react-native-maps';
import { useTheme } from './theme/ThemeProvider';

export interface RouteMapHandle {
  recenter: () => void;
}

export interface RouteMapProps {
  points: { lat: number; lng: number; segment?: number }[];
  live?: boolean; // follow the newest point
  follow?: boolean;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
  edgePadding?: { top: number; right: number; bottom: number; left: number };
  onUserPan?: () => void;
}

/**
 * Apple Maps (react-native-maps, no API key needed on iOS).
 * Paused stretches are drawn as separate polylines so no straight line jumps across a pause.
 */
export const RouteMap = forwardRef<RouteMapHandle, RouteMapProps>(function RouteMap({ points, live, follow = true, style, interactive = true, edgePadding, onUserPan }, ref) {
  const { c, scheme } = useTheme();
  const map = useRef<MapView>(null);
  const pad = edgePadding ?? { top: 60, right: 40, bottom: 60, left: 40 };

  const segments = useMemo(() => {
    const out: LatLng[][] = [];
    let cur: LatLng[] = [];
    let seg = points[0]?.segment ?? 0;
    for (const p of points) {
      if ((p.segment ?? 0) !== seg) {
        if (cur.length) out.push(cur);
        cur = [];
        seg = p.segment ?? 0;
      }
      cur.push({ latitude: p.lat, longitude: p.lng });
    }
    if (cur.length) out.push(cur);
    return out;
  }, [points]);

  const first = points[0];
  const last = points[points.length - 1];

  const fit = (animated: boolean) => {
    if (!map.current || points.length === 0) return;
    if (points.length === 1) {
      map.current.animateCamera({ center: { latitude: points[0].lat, longitude: points[0].lng }, zoom: 16 }, { duration: animated ? 400 : 0 });
      return;
    }
    map.current.fitToCoordinates(
      points.map((p) => ({ latitude: p.lat, longitude: p.lng })),
      { edgePadding: pad, animated },
    );
  };

  useImperativeHandle(ref, () => ({
    recenter: () => {
      if (live && last) map.current?.animateCamera({ center: { latitude: last.lat, longitude: last.lng } }, { duration: 300 });
      else fit(true);
    },
  }));

  useEffect(() => {
    if (!last) return;
    if (live) {
      if (follow) map.current?.animateCamera({ center: { latitude: last.lat, longitude: last.lng } }, { duration: 500 });
    } else {
      const t = setTimeout(() => fit(false), 150);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last?.lat, last?.lng, live, follow, points.length]);

  return (
    <View style={[{ overflow: 'hidden', backgroundColor: c.alt }, style]}>
      <MapView
        ref={map}
        style={{ flex: 1 }}
        userInterfaceStyle={scheme}
        mapType="mutedStandard"
        showsUserLocation={!!live}
        showsCompass={false}
        showsPointsOfInterests={false}
        showsBuildings={false}
        pitchEnabled={false}
        rotateEnabled={interactive}
        scrollEnabled={interactive}
        zoomEnabled={interactive}
        toolbarEnabled={false}
        onPanDrag={onUserPan}
        initialCamera={first ? { center: { latitude: first.lat, longitude: first.lng }, zoom: 16, heading: 0, pitch: 0 } : undefined}
        accessibilityLabel={points.length ? 'Mapa del recorrido' : 'Mapa'}
      >
        {segments.map((s, i) => (
          <Polyline key={i} coordinates={s} strokeColor={c.accent} strokeWidth={5} lineCap="round" lineJoin="round" />
        ))}
        {first ? (
          <Marker coordinate={{ latitude: first.lat, longitude: first.lng }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} accessibilityLabel="Inicio">
            <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: c.ink, borderWidth: 3, borderColor: c.accent }} />
          </Marker>
        ) : null}
        {!live && last && points.length > 1 ? (
          <Marker coordinate={{ latitude: last.lat, longitude: last.lng }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} accessibilityLabel="Final">
            <View style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: c.accent, borderWidth: 2, borderColor: c.ink }} />
          </Marker>
        ) : null}
      </MapView>
    </View>
  );
});
