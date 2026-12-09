import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { View } from 'react-native';
import { T } from './primitives';
import type { RouteMapHandle, RouteMapProps } from './RouteMap';
import { useTheme } from './theme/ThemeProvider';

export type { RouteMapHandle, RouteMapProps } from './RouteMap';

/**
 * Web build (browser / home-screen web app): OpenStreetMap tiles through Leaflet.
 * Apple Maps exists only in the iPhone build. Paused stretches are separate lines.
 * Dark appearance inverts the tiles so the map does not glare.
 */
export const RouteMap = forwardRef<RouteMapHandle, RouteMapProps>(function RouteMapWeb({ points, live, follow = true, style, interactive = true, edgePadding, onUserPan }, ref) {
  const { c, scheme } = useTheme();
  const host = useRef<React.ComponentRef<typeof View>>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);
  const pad = edgePadding ?? { top: 40, right: 40, bottom: 40, left: 40 };
  const panCb = useRef(onUserPan);
  panCb.current = onUserPan;

  const fit = (animate: boolean) => {
    const m = map.current;
    if (!m || !points.length) return;
    if (points.length === 1) {
      m.setView([points[0].lat, points[0].lng], 17, { animate });
      return;
    }
    const b = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
    m.fitBounds(b, { paddingTopLeft: [pad.left, pad.top], paddingBottomRight: [pad.right, pad.bottom], maxZoom: 17, animate });
  };

  useImperativeHandle(ref, () => ({
    recenter: () => {
      const m = map.current;
      const last = points[points.length - 1];
      if (!m || !last) return;
      if (live) m.setView([last.lat, last.lng], Math.max(m.getZoom(), 16));
      else fit(true);
    },
  }));

  // Create the map once.
  useEffect(() => {
    const el = host.current as unknown as HTMLElement | null;
    if (!el || map.current) return;
    const m = L.map(el, {
      zoomControl: false,
      dragging: interactive,
      touchZoom: interactive,
      scrollWheelZoom: interactive,
      doubleClickZoom: interactive,
      boxZoom: false,
      keyboard: false,
    });
    m.attributionControl.setPrefix(false);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    m.setView([40.4168, -3.7038], 5);
    m.on('dragstart', () => panCb.current?.());
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => m.invalidateSize()) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      m.remove();
      map.current = null;
      layer.current = null;
      fitted.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dark appearance: invert the tiles only, not the route.
  useEffect(() => {
    const pane = map.current?.getPane('tilePane');
    if (pane) pane.style.filter = scheme === 'dark' ? 'invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9)' : '';
  }, [scheme]);

  // Draw the route and keep it in view.
  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    if (!points.length) return;
    const segs: [number, number][][] = [];
    let cur: [number, number][] = [];
    let seg = points[0].segment ?? 0;
    for (const p of points) {
      if ((p.segment ?? 0) !== seg) {
        if (cur.length) segs.push(cur);
        cur = [];
        seg = p.segment ?? 0;
      }
      cur.push([p.lat, p.lng]);
    }
    if (cur.length) segs.push(cur);
    for (const s of segs) L.polyline(s, { color: c.accent, weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }).addTo(g);
    const first = points[0];
    const last = points[points.length - 1];
    L.circleMarker([first.lat, first.lng], { radius: 7, color: c.accent, weight: 3, fillColor: c.ink, fillOpacity: 1 }).addTo(g);
    if (points.length > 1) L.circleMarker([last.lat, last.lng], { radius: 7, color: '#FFFFFF', weight: 3, fillColor: c.accent, fillOpacity: 1 }).addTo(g);

    if (live) {
      if (follow) m.setView([last.lat, last.lng], fitted.current ? Math.max(m.getZoom(), 15) : 17, { animate: fitted.current });
      fitted.current = true;
    } else if (!fitted.current) {
      fit(false);
      fitted.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, live, follow, c.accent, c.ink]);

  return (
    <View style={[{ backgroundColor: c.alt, overflow: 'hidden' }, style]} accessibilityLabel="Mapa del recorrido">
      <View ref={host} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 0 }} />
      {points.length === 0 ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 16, top: 16, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: c.ground }}>
          <T v="meta" tone="ink2">
            {live ? 'Esperando la primera posición' : 'Sin recorrido'}
          </T>
        </View>
      ) : null}
    </View>
  );
});
