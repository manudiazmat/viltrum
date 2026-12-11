# Product

<!-- impeccable:product-schema 1 -->

## Platform

ios

## Stack

React Native + Expo SDK 58 (development build), TypeScript, Expo Router, Reanimated 4, Zustand, expo-sqlite, expo-location + expo-task-manager, react-native-maps (Apple Maps). Chosen by the brief (VILTRUM master prompt, section 3).

## Users

One person who trains several disciplines in the same week (strength, boxing, running, outdoor, machine cardio, mobility) and wants one place to plan, record and see real progress. Used in the gym between sets with sweaty hands, on the street with the phone locked in a pocket, and at home on the sofa planning the week.

## Product Purpose

VILTRUM — Performance System. Plan, record, analyse and improve every sporting activity from one place, offline, with the data on the device. Success: the user opens it before every session, logs without friction during it, and sees measurable evolution afterwards.

## Positioning

Not a gym logger and not a running app: a single training record across disciplines, where each discipline keeps its own metrics (sets × reps × kg, rounds, GPS splits, intervals) and no metric is blended into a fake "score".

## Operating Context

- During a strength session: one hand, 60–180 s rests, needs last session's weight and reps at a glance.
- During boxing: phone on a bench metres away; the round bell must be audible and the state must survive the screen locking.
- During a run or hike: phone locked in a pocket; GPS must keep recording in the background.
- Planning: weekly template (Upper A, Boxing, Active recovery, Lower, Easy cardio/rest, Upper B, Rest).

## Capabilities and Constraints

- Offline-first, local SQLite, export/import JSON backup with validation and de-duplication.
- Double progression with a suggested load that the user must confirm; never automatic.
- Rest is a planned state, never a broken streak. Daily streaks exist since 0.6 (user request, 2026-12-11), personal and per pair of friends, and a planned rest day keeps them alive.
- Background GPS needs a development build and a real iPhone to verify; it must not be claimed as working before that.
- Social (0.6, optional, Supabase): one anonymous profile per device with name and photo, friends by code, direct and group chats, shared streaks and an AI coach (Claude via an Edge Function). Without a configured server the app is unchanged and offline.
- 0.7 (user request, 2026-12-11): the AI coach can propose changes to plan, template, sessions, routines, exercises, goals, profile and weight; each change is a card that applies only on «Aplicar». A remote MCP connector lets the Claude app (mobile, web, desktop) read a training summary the device mirrors to the person's Supabase and queue changes that the device applies. One action catalogue (`supabase/functions/_shared/actions.ts`) serves both.
- Future (not implemented): cloud sync of training data, Apple Health, Apple Watch, push notifications for messages.

## Brand Commitments

- Name VILTRUM, descriptor PERFORMANCE SYSTEM, claim THE DISCIPLINE OF ASCENSION.
- Palette fixed by the brief: carbon #101114, #17191E, #202329, #292D35; imperial red #C83B43 (identity, used sparingly), dark red #8F252E; cold white #F4F4F2; grey #92959D; silver #B9BEC8.
- Visual style: neumorphic, simple, clean and minimal; light is the default appearance and dark remains available (user decisions, 2026-12-09).
- The user asked to use the Viltrumite Empire logo from Invincible; it is a protected mark and is not used. The VILTRUM mark is an original bold red V on a raised white disc (replaced the earlier chevron insignia at the user's request).
- Simplicity first (user request): labelled tabs (five since 0.6: Hoy, Entrenar, Plan, Progreso, Social), one obvious primary action per screen, plain Spanish names (no Upper/Lower, no English taglines).
- Original geometric, symmetric badge. No Invincible logos, crests, characters or uniforms.
- Structure and composition references: three app shots supplied by the user (Flexon home with day strip, session hero card and floating tab bar; a run-club concept with metric tiles over a map; a fitness home redesign). Nike marks in one reference are not to be used.

## Evidence on Hand

- Seven original AI-generated monochrome photographs (Magnific, user's account) in `assets/photos/`.
- Preloaded routines Upper A, Lower, Upper B with exact sets and rep ranges from the brief.
- No users, testimonials or statistics exist; none may be invented. Sample data shown in previews is labelled as demo.

## Product Principles

1. Every number is real and comes from a recorded session.
2. Intelligent consistency, not compulsive training: rest counts as part of the plan.
3. Logging during exercise is one thumb and one glance.
4. Private by default: routes, sets, measurements and progress photos stay on the device; Social shares only name, profile photo, messages and which days were training or rest.
5. Say what is not built yet instead of faking it.

## Accessibility & Inclusion

Large touch targets (≥ 44 pt, primary controls ≥ 56 pt), high contrast in both appearances, Dynamic Type respected, VoiceOver labels on every icon control, Reduce Motion honoured, audio cues paired with haptics and visible state.
