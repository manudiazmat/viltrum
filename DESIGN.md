# VILTRUM — Design system

Source of truth for tokens: `src/ui/theme/tokens.ts`. This file records the decisions behind them.

## World (revisión 2026-12-09: neomorfismo)

**Disciplina hecha relieve.** Decisión del usuario: app sencilla, limpia, minimalista y neomorfista (referencias: botones en relieve y hundidos, insignia blanca en relieve). Cada superficie es el propio fondo, modelada solo por dos sombras suaves (luz arriba-izquierda, sombra abajo-derecha):

- **En relieve** (raised): todo lo que se puede pulsar o que agrupa contenido: tarjetas, botones, chips sin seleccionar, la barra de pestañas.
- **Hundido** (inset): pozos que contienen un valor o un estado seleccionado: campos, celdas de series, pista del deslizador, chip/día/pestaña activos, barras de progreso.
- **Rojo**: único color en la interfaz, para la acción principal (Empezar, Guardar, el botón de deslizar), el elemento activo y el progreso.
- Sin fotografía en la app: la identidad la llevan la insignia en relieve, la tipografía y el rojo. Las fotos generadas siguen en `assets/photos/` sin usarse.

La art direction de design-taste-frontend (`true-black-flat`) prohibía sombras en reposo; aquí manda el brief del usuario. Se conserva de ella: color solo en datos y acción, gráficas sin adornos, jerarquía tipográfica.

## Mark and navigation

- Marca: un isotipo circular en relieve con tres ranuras verticales, claro u oscuro según el tema; sin lema ni descriptor.
- Barra de pestañas flotante con 5 pestañas (Hoy, Entrenar, Plan, Progreso, Social) y su nombre visible bajo el icono; la activa queda hundida y en rojo. El ancho de cada pestaña se ajusta para caber en un iPhone de 375 pt. Un punto rojo sobre Social indica mensajes sin leer.
- Rachas: una llama con el número en una cápsula hundida (`StreakBadge`); roja y rellena si hoy ya cuenta, gris si está pendiente. Fotos de perfil en un disco en relieve (`Avatar`), con iniciales si no hay foto.
- Chat: burbujas propias en rojo a la derecha, ajenas en relieve a la izquierda.
- Inicio: un único botón rojo «Empezar» en la tarjeta del día (sustituye al deslizador).

## Appearances

Decisión del usuario (2026-12-09, 2.ª revisión): claro = blanco, negro y rojo; oscuro = casi negro, blanco y rojo. Sin grises azulados ni colores de disciplina: las disciplinas se distinguen por icono y nombre, y sus puntos usan una escala de rojo a negro/blanco (`c.tone`).

| Role | Claro (por defecto) | Oscuro |
| --- | --- | --- |
| ground = surface | #F4F4F5 | #141415 |
| raised (pozos planos) | #ECECEE | #0F0F10 |
| alt (pistas) | #E2E2E5 | #242426 |
| ink | #0B0B0C | #FFFFFF |
| ink-2 | #2C2C30 | #D9D9DC |
| muted (≥ 4,5:1) | #5F5F66 | #9E9EA4 |
| accent | #D4111B | #E3222B |
| positive (check de serie) | ink | ink |
| sombra | rgba(0,0,0,.14) | rgba(0,0,0,.75) |
| luz | #FFFFFF | rgba(255,255,255,.05) |

Sombras con `boxShadow` (React Native 0.76+, también en web): `neu(c, 'raised' | 'inset', profundidad)` en `src/ui/theme/tokens.ts`. Profundidad 3–4 para controles, 5–7 para tarjetas, 9–16 para piezas protagonistas (tarjeta de sesión, insignia de bienvenida, anillo del temporizador).

## Disciplines

Each discipline has a glyph (lucide line icon) and a muted identity tone used only as a 8 pt mark, a calendar dot and the series colour in the weekly discipline chart. Tones are equal-lightness and low-chroma so no chart becomes a rainbow.

strength #C83B43 · combat #C98A55 · run #6E9CC0 · outdoor #7FA48A · cardio #B7A160 · recovery #8DB3AE · custom #92959D

## Type

- Display and figures: **Archivo** 600/700, tracking −0.5 to −1.5, tabular figures. Used for the wordmark, screen titles, session titles and every sport number (kg, km, pace, time).
- Interface: **Inter** 400/500/600. Body 16, label 13–14, meta 12, floor 11.
- Scale (pt): figure-xl 64 · figure-l 44 · title 30 · heading 22 · body 16 · label 14 · meta 12. All text scales with Dynamic Type (`allowFontScaling`, capped at 1.4× on figures that must fit).
- Sentence case everywhere. No tracked capitals except the wordmark and the descriptor PERFORMANCE SYSTEM under it.

## Space, shape, depth

- 4-pt grid; screen margin 20; gap between blocks 28 (más aire que en plano para que respiren las sombras); inside a card 16–20.
- Radius: cards 24, session card 28, controls are full pills (height 48 / 58), chips 999.
- Depth only by the neumorphic shadow pair; no borders.
- Touch targets ≥ 44 pt; primary actions 56 pt.

## Components (src/ui)

Screen, Text, Figure, Button (primary red / secondary ink-inverted / quiet), IconButton, Card, PhotoCard, DayStrip, Chip, Segmented, Stat, ProgressBar (goal), ListRow, SwipeToStart, Stepper, Field, EmptyState, ErrorState, LoadingState, OfflineNote, Badge (logo), charts (Bars, Line, StackedDays).

## Motion (owned by emil-design-eng, see `src/ui/motion.ts`)

- Press: scale 0.97, 120 ms ease-out, haptic light.
- Enter/exit of sheets and toasts: 220 ms `cubic-bezier(0.23,1,0.32,1)`; exits faster (160 ms).
- On-screen movement (tab pill, day selection): spring `{ damping: 22, stiffness: 260 }`, no overshoot in UI chrome.
- Timers tick without animation; the ring/bar advances linearly.
- No entrance choreography on app screens. Reduce Motion: travel removed, opacity kept.

## States

Every data block ships loading (skeleton tone, no spinner wheel on cards), empty (says what to do next, with the action), error (names the problem and the retry), offline (a quiet line: everything works offline; only cloud features would need a network, and none exist yet).
