# VILTRUM

App de entrenamiento para iPhone: planifica tu semana, entrena fuerza, boxeo, carrera con GPS, outdoor, cardio y recuperación, y mira cómo avanzas. Todo se guarda en el propio dispositivo.

Versión 0.7.0 · React Native + Expo SDK 58.

## 0. Usarla desde GitHub en tu iPhone (versión web)

La carpeta `docs/` ya contiene la app compilada, lista para GitHub Pages. No hace falta instalar nada.

1. Crea en GitHub un repositorio llamado exactamente **`viltrum`** (en minúsculas). Si usas otro nombre, la web no cargará: hay que recompilar con `VILTRUM_BASE_URL=/otro-nombre` (ver más abajo).
2. Sube **todo el contenido de esta carpeta** al repositorio. La forma más fácil es [GitHub Desktop](https://desktop.github.com): *File › Add local repository* → elige esta carpeta → *Publish repository* (desmarca «Keep this code private» si tu plan no incluye Pages privadas). La subida por arrastrar en la web de GitHub admite como mucho 100 archivos por vez, así que habría que hacerla en varias tandas.
3. En el repositorio: *Settings › Pages › Build and deployment* → *Source: Deploy from a branch* → rama **`main`**, carpeta **`/docs`** → *Save*.
4. Espera uno o dos minutos y abre `https://TU-USUARIO.github.io/viltrum/` en **Safari** del iPhone.
5. Botón Compartir → **Añadir a pantalla de inicio**. Se abre a pantalla completa con su icono y, tras la primera carga, funciona sin conexión.

Qué tiene la versión web: todo menos lo exclusivo de iOS. La ubicación se pide la primera vez que abres Correr; el recorrido se dibuja sobre un mapa de OpenStreetMap (necesita datos móviles para el mapa, no para medir). Mientras corres, la pantalla se mantiene encendida.

Qué no tiene: si bloqueas el iPhone o cambias de app, iOS pausa la web y la ruta deja de registrarse hasta que vuelvas; no hay avisos ni sonidos con la pantalla apagada. Tus datos viven dentro de la app de la pantalla de inicio: si la borras, se borran (haz copia desde *Perfil › Datos*).

Para regenerar `docs/` después de cambiar el código:

```bash
npm install
npm run build:github                 # repositorio «viltrum»
# otro nombre de repositorio:
VILTRUM_BASE_URL=/mi-repo npx expo export --platform web --output-dir dist-github && node scripts/make-github-pages.mjs /mi-repo
```

---

## 1. Puesta en marcha rápida

Requisitos: Node 20+ (probado con Node 22), npm, un Mac con Xcode 26+ **o** una cuenta de Expo para compilar en la nube con EAS.

```bash
npm install
npm run typecheck     # TypeScript estricto
npm test              # 42 tests de lógica de dominio (incluidas las rachas)
npx expo start --web  # vista previa en el navegador (sin mapas reales ni GPS en segundo plano)
```

> Expo Go **no sirve** para esta app: el GPS en segundo plano, las notificaciones de los temporizadores y los mapas necesitan una *development build*.

## 2. Ejecutar en tu iPhone

### Opción A — con un Mac y Xcode (gratis)

1. Conecta el iPhone por cable y activa *Ajustes › Privacidad y seguridad › Modo desarrollador*.
2. Abre `app.json` y cambia `ios.bundleIdentifier` (`com.viltrum.performance`) por uno tuyo, p. ej. `com.tunombre.viltrum`.
3. Ejecuta:
   ```bash
   npx expo run:ios --device
   ```
   Elige tu iPhone. La primera vez Xcode te pedirá un *Team*: con tu Apple ID gratuito funciona, pero la app caduca a los 7 días; con la cuenta de Apple Developer (99 €/año) no caduca.
4. En el iPhone: *Ajustes › General › VPN y gestión de dispositivos* › confía en tu certificado.

### Opción B — compilación en la nube con EAS (sin Mac)

1. `npm i -g eas-cli` y `eas login` (cuenta gratuita de Expo).
2. `eas build:configure` (ya existe `eas.json` con los perfiles `development`, `preview` y `production`).
3. Registra el iPhone: `eas device:create` y abre el enlace desde el propio iPhone.
4. `eas build --profile development --platform ios` → instala desde el enlace/QR.
5. Arranca Metro con `npx expo start --dev-client` y abre la app.

Para instalar en un iPhone físico con EAS **hace falta una cuenta de Apple Developer** (99 €/año). Para una build sin Metro: `eas build --profile preview --platform ios`. Para TestFlight/App Store: `eas build --profile production` y `eas submit`.

### Qué no necesita configuración
- **Mapas**: Apple Maps vía `react-native-maps`; no requiere clave de API en iOS.
- **Sin servidor para lo básico**: planificar, registrar y ver el progreso funciona sin conexión, sin cuentas ni claves. Solo la pestaña Social necesita el servidor del apartado siguiente.

## Social: perfiles, amigos, chats, rachas, entrenador IA y conector de Claude

Lo que hay en la pestaña **Social**:

- **Perfil por dispositivo**: nombre y foto. No pide correo ni contraseña: la app crea una cuenta anónima ligada al dispositivo. Si borras la app o cambias de iPhone, empiezas con un perfil nuevo.
- **Amigos por código**: cada perfil tiene un código de 8 caracteres (p. ej. `DLHZ-R27F`). Al escribir el de otro, quedáis como amigos los dos a la vez y se crea vuestro chat.
- **Chats**: uno por cada amigo, más grupos con varios amigos. Los mensajes llegan en tiempo real y la pestaña muestra un punto rojo si hay mensajes sin leer.
- **Rachas**: una propia, que funciona sin conexión y aparece también en Hoy, y otra de pareja con cada amigo, que cuenta desde que os añadís. Suma cada día con un entreno; un **descanso planificado no la rompe**; un día sin nada la corta. La de pareja se mantiene si ese día los dos cumplís.
- **Entrenador IA** (0.7): un chat con Claude que conoce tus entrenamientos recientes (con las series de fuerza), tu plan, tu plantilla, tus rutinas, tus objetivos y tu racha. Puede **proponer cambios** en el plan, la plantilla semanal, los entrenamientos hechos, las rutinas y los ejercicios, los objetivos, el perfil y el peso. Cada propuesta aparece como una tarjeta con **Aplicar** y **Descartar**, y nada cambia hasta que pulsas Aplicar. Tiene un límite de 40 preguntas al día por persona.
- **Conector para la app de Claude** (0.7): desde la app de Claude del móvil (o la web, o la de escritorio) puedes consultar VILTRUM y pedirle cambios. Se activa en *Social › Conectar con la app de Claude*.

Qué sale del dispositivo: tu nombre, tu foto, tus mensajes y **qué días entrenaste o descansaste** (para las rachas). Al usar el entrenador se envía un resumen de texto de tus entrenamientos; la conversación con él se guarda solo en el dispositivo. **Solo si activas el conector de Claude**, se guarda en tu servidor un resumen de tus entrenamientos (fechas, disciplinas, duración, distancia, series, plan, rutinas, objetivos y peso), que se borra al desactivarlo. Las rutas GPS, las fotos de progreso y el resto de medidas nunca salen del iPhone.

### Activarlo (una vez, unos 10 minutos)

1. Crea un proyecto gratuito en [supabase.com](https://supabase.com).
2. *SQL Editor › New query*: pega el archivo `supabase/schema.sql` entero y pulsa *Run*. Se puede volver a ejecutar sin problema.
3. *Authentication › Sign In / Providers*: activa **Allow anonymous sign-ins**.
4. *Project Settings › API Keys*: copia la **URL del proyecto** y la **clave publishable** (o la *anon* de *Legacy API Keys*). Pégalas en `src/services/social/config.ts`. Las dos son públicas por diseño: lo que protege los datos son las reglas de `schema.sql`.
5. Recompila: `npm run build:github` para la versión web de `docs/` y `npx expo run:ios --device` para el iPhone. Esta versión añade módulos nativos (`async-storage`, `image-manipulator`), así que la app nativa necesita una build nueva.

**Entrenador IA** (opcional, de pago por uso en Anthropic):

1. Crea una clave en [console.anthropic.com](https://console.anthropic.com).
2. Despliega la función `supabase/functions/coach/index.ts` con el nombre **`coach`**, de una de estas dos formas:
   - Desde la web: *Edge Functions › Deploy a new function › Via Editor*, pega el archivo y despliega.
   - Desde el terminal:
     ```bash
     npx supabase login
     npx supabase link --project-ref TU_REF
     npx supabase functions deploy coach
     npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
     ```
3. Si la desplegaste desde la web, añade el secreto `ANTHROPIC_API_KEY` en *Edge Functions › Secrets*.
4. Ajustes opcionales: `COACH_MODEL` (por defecto `claude-haiku-5-5`) y `COACH_DAILY_LIMIT` (por defecto `40`).

**Conector para la app de Claude** (opcional; necesita una cuenta de claude.ai):

1. Despliega la función `supabase/functions/mcp` con el nombre **`mcp`** y **sin verificación de JWT**. La app de Claude no tiene sesión de Supabase: se identifica con tu enlace personal.
   - Desde el terminal: `npx supabase functions deploy mcp --no-verify-jwt`. Usa el `supabase/config.toml` incluido.
   - Desde la web: crea la función con el código de `handler.ts`, `index.ts` y `../_shared/actions.ts`, y desactiva *Enforce JWT verification*.
2. En VILTRUM: *Social › Conectar con la app de Claude* › activa el interruptor y copia el enlace.
3. En **claude.ai desde el navegador** (o la app de escritorio): *Ajustes › Conectores › Añadir conector personalizado*. Pon el nombre «VILTRUM», pega el enlace y pulsa *Añadir*. Desde el móvil no se pueden añadir conectores nuevos, pero una vez añadido aparece también en la app de Claude del móvil.
4. Prueba en la app de Claude: «¿Qué tengo esta semana en VILTRUM?» o «muéveme la pierna al jueves».

Cómo funciona: el iPhone sube un resumen cada vez que cambias algo. Claude lo lee a través de la función `mcp`. Los cambios que pide Claude quedan en cola (tabla `coach_commands`) y VILTRUM los aplica en el iPhone: al momento si la app está abierta y, si no, al abrirla. En *Social › Conectar con la app de Claude* ves la lista de cambios hechos desde Claude y si se aplicaron. El enlace funciona como una contraseña: si se filtra, genera uno nuevo desde esa pantalla.

### Límites conocidos

- No hay notificaciones push de mensajes nuevos: se ven al abrir la app (punto rojo en Social).
- Los cambios pedidos desde la app de Claude con VILTRUM cerrada se aplican al abrirla; Claude no puede despertar la app en el iPhone.
- Las herramientas de lectura del conector cubren un año de entrenamientos y el plan de 4 semanas atrás a 8 semanas vista.
- Supabase limita a 30 por hora y por IP la creación de perfiles anónimos.
- La foto de perfil está en un bucket público con una ruta difícil de adivinar: quien tenga el enlace puede verla.
- *Perfil › Borrar mi perfil social* elimina del servidor tu perfil, tu foto, tus amistades, tus chats directos y tus días de racha. Los grupos siguen existiendo para los demás.

## 3. Lo que debes probar tú en un iPhone real (no se ha podido hacer aquí)

Este proyecto se construyó en un entorno Linux sin Mac ni iPhone. **No afirmo que el GPS en segundo plano funcione hasta que se pruebe en un dispositivo.** Checklist recomendado:

1. Running › Permitir ubicación › elegir **«Siempre»**. Empieza una carrera, bloquea el iPhone 5 minutos caminando, desbloquea: la ruta debe estar completa.
2. Durante una carrera, cambia a otra app (Música) y vuelve.
3. Fuerza la salida de la app en mitad de una carrera y ábrela: Inicio debe ofrecer **Continuar** y la ruta registrada debe seguir ahí.
4. Pausa/autopausa: párate 10 s en un semáforo; el estado debe pasar a «Autopausa».
5. Boxeo: inicia 3 rounds de 30 s, bloquea el iPhone: deben llegar avisos con campana en cada cambio.
6. Fuerza: marca una serie, bloquea durante el descanso; al acabar debe sonar el aviso.
7. Exportar copia › guardar en Archivos; borrar datos; importar la copia: todo debe volver sin duplicados (importa dos veces para comprobarlo).

## 4. Arquitectura

```
src/
  app/                 Rutas (Expo Router). Solo pantallas.
    (tabs)/            Inicio · Plan · Entrenar · Progreso · Historial
    plan/ train/ session/ progress/ profile/
  domain/              Lógica pura y testeada: modelos, deportes, GPS, fuerza,
                       progresión doble, temporizadores, estadísticas, validación de copias
  db/                  SQLite: esquema versionado (PRAGMA user_version), seed, repositorios
  services/            Nativos: GPS + TaskManager, sonido/hápticos/notificaciones,
                       copias de seguridad, fotos privadas, zona de privacidad (Keychain)
  features/            Casos de uso que combinan dominio y datos (semana, progreso, temporizador de descanso…)
  state/               Zustand (ajustes/perfil), useQuery reactivo, canal de selección
  ui/                  Sistema de diseño: tokens, tema claro/oscuro, componentes, gráficas SVG, mapa
```

**Separación**: la interfaz nunca habla con SQLite; usa repositorios. El dominio no importa nada de React Native, por eso se testea con Jest sin dispositivo.

**Modelo de datos** (19 entidades del documento): `training_sessions` es el sobre común (id, fecha, inicio, fin, duración, tipo, estado, notas, RPE, sensaciones, etiquetas) y guarda los datos específicos de cada disciplina en un JSON tipado (`SessionData`: fuerza, combate, cardio, GPS, recuperación, personalizada). Las series (`training_sets`), puntos GPS (`gps_points`, clave única `(session, ts)` contra duplicados), parciales, rutas, medidas, fotos, récords, objetivos, plantillas y protocolos HIIT tienen tabla propia. Migración v2 incluida como ejemplo.

**Persistencia y recuperación**: los temporizadores se guardan como marcas de tiempo absolutas (no contadores), así el estado es exacto tras bloquear el iPhone o si iOS cierra la app. Las sesiones en curso, el cronómetro, el descanso, los rounds y el seguimiento GPS se guardan en `active_state` y se recuperan al abrir.

**GPS**: `services/tracking.ts`. Tarea de `expo-task-manager` registrada al arrancar; cada lote de posiciones se filtra (precisión, duplicados, orden, velocidad imposible por deporte, *jitter* parado), aplica autopausa (con segmentos, para que la pausa no sume distancia) y se escribe directamente en SQLite. Distancia (haversine), tiempo en movimiento, parciales por km con interpolación, desnivel con histéresis, mejor ritmo por ventana de 400 m, mejores marcas 1/5/10/21/42 km, calorías estimadas y simplificación Douglas-Peucker para rutas favoritas. Si el usuario solo concede «Al usar la app», se usa un seguimiento en primer plano y se le avisa claramente.

**Preparado para el futuro (no implementado, sin integraciones ficticias)**: sincronización en la nube y cuenta (ids UUID, `updated_at`, copias JSON con versión de esquema), Apple Health y Apple Watch (el modelo admite FC y métricas por disciplina; requieren módulos nativos). Su estado se muestra en *Perfil › Privacidad*. Desde 0.6 hay perfil social, chats, rachas y entrenador IA opcionales, y desde 0.7 un conector para la app de Claude (ver «Social»).

## 5. Diseño

- **Estilo neomorfista**, sencillo y minimalista: superficies del mismo color que el fondo, en relieve (lo que se pulsa) o hundidas (valores y estados seleccionados). Modo claro (blanco, negro y rojo) por defecto y modo oscuro (casi negro, blanco y rojo) en Perfil.
- `PRODUCT.md` y `DESIGN.md`: registro de producto y sistema de diseño (tokens y función `neu()` en `src/ui/theme/tokens.ts`).
- Identidad original en `assets/brand/`: un isotipo circular en relieve con tres ranuras verticales, adaptado a ambos temas (icono claro y oscuro para iOS 18+, splash, isotipo SVG/PNG y logotipos).
- Navegación simplificada: 4 pestañas con nombre (Hoy, Entrenar, Plan, Progreso). El historial está dentro de Progreso. La pantalla Hoy tiene un único botón Empezar para la sesión del día.
- Fotografía: retirada de la interfaz para mantenerla limpia. Las 7 fotos generadas siguen en `assets/photos/` por si las quieres recuperar.
- Tipografía: Archivo (cifras y títulos) + Inter (interfaz), con cifras tabulares.

Reparto de las skills pedidas:

| Skill | Responsabilidad en este proyecto |
| --- | --- |
| impeccable | Registro de producto (PRODUCT.md), sistema de diseño y tokens (DESIGN.md), estados (carga, vacío, error, éxito, sin conexión), accesibilidad y conformidad iOS |
| design-taste-frontend | Dirección de arte de pantallas de app: estilo `true-black-flat` (semilla 572708059) con la paleta del documento; elevación solo por luminosidad, color solo en datos, sin sombras en reposo, gráficas sin adornos |
| emil-design-eng | Movimiento e interacción: diálogos que entran desde 0,96 (nunca desde 0), pulsación 0,97 en 120 ms con ease-out fuerte, muelles críticamente amortiguados en la barra y los segmentados, *swipe to start* con velocidad, salidas más rápidas que entradas, Reduce Motion respetado (`src/ui/motion.ts`) |

## 6. Pruebas realizadas (resultados reales)

- `npm run typecheck`: sin errores.
- `npm test`: **29/29** tests (formato es-ES, calendario ISO, volumen, 1RM, progresión doble, filtrado GPS, distancia por segmentos, parciales, mejor esfuerzo, desnivel, autopausa, simplificación, cronómetros y cuentas atrás con pausa, programas de rounds y HIIT, objetivos, validación de copias).
- `expo export --platform web`: compila todas las rutas en un único paquete; `tools`: script que lo convierte en artefacto (rutas relativas, base SQLite en el navegador).
- `expo prebuild --platform ios`: genera el proyecto; `Info.plist` contiene `UIBackgroundModes: location`, los textos de permisos y los sonidos de notificación.
- `expo-doctor`: 18/20 (los 2 fallos requieren conexión a la API de Expo, no disponible en este entorno).
- Recorrido E2E automatizado en el navegador (390×844, oscuro y claro): onboarding, sesión de fuerza desde Upper A con 3 series y descanso, cierre con RPE, detalle con volumen, la primera sesión no genera récords falsos, registro manual de una carrera, temporizador de boxeo, plan, progreso, historial, persistencia tras recargar. **11/11 PASS, 0 errores de consola** (repetido tras el rediseño neomorfista, en claro y en oscuro).
- **No probado**: nada en iPhone físico ni simulador (GPS real, segundo plano, mapas Apple, notificaciones, hápticos, fotos, compartir archivo). Ver sección 3.

## 7. Funciones

### Implementadas
- Onboarding con perfil (altura 175 por defecto, peso, nacimiento).
- **Inicio**: saludo, fecha y semana, tira semanal con estado por día, tarjeta de sesión con foto y *desliza para empezar*, accesos rápidos, actividades/cumplimiento, tiempo, distancia, volumen y rounds por separado, objetivos, minutos por día y disciplina, últimas actividades, aviso de sesión en curso.
- **Plan**: semana y mes, navegación, programadas/completadas/pendientes/sin registrar/descanso, crear, editar, duplicar, reprogramar, eliminar, marcar descanso, completar desde el calendario (solo con sesión registrada), semana base editable y aplicable sin duplicar.
- **Fuerza**: biblioteca (40 ejercicios + propios), rutinas Upper A / Lower / Upper B precargadas y editables (series, rangos, RIR, descanso, notas, orden, superseries), sesión con series de calentamiento/efectivas/descarga, peso corporal (lastre), asistidas, unilaterales y por tiempo, última sesión visible, sugerencia de progresión doble que el usuario acepta o rechaza, temporizador de descanso (±15 s, pausa, saltar, aviso con pantalla bloqueada), cronómetro de sesión con pausa, guardado automático, edición posterior, resumen con volumen, comparación y récords.
- **Boxeo**: 8 tipos de sesión, rounds/duración/descanso configurables, cuenta atrás, campana y pitidos, pausar/saltar/terminar, recuperación tras cierre, resumen.
- **Running y outdoor**: permisos explicados, precisión en vivo, tipo de carrera, objetivos, autopausa, aviso por km, mapa a pantalla completa que sigue al usuario, métricas (distancia, tiempo, ritmo actual y medio, velocidad, desnivel), bloqueo de controles, vista de solo métricas, pérdida de señal, resumen con mapa, parciales y gráfica de ritmo, ruta favorita, historial de rutas. Caminar, senderismo, ciclismo (velocidad en vez de ritmo), ruta outdoor y excursión.
- **Cardio**: cinta, bici, elíptica, remo, escaladora, cardio libre con cronómetro, distancia, velocidad, inclinación, resistencia, FC manual e intervalos; **HIIT** con trabajo, descanso, rondas, bloques, calentamiento y vuelta a la calma, y protocolos guardados.
- **Recuperación**: movilidad, estiramientos, yoga, recuperación activa, respiración, flexibilidad; ejercicios, zonas, intensidad, sensaciones.
- **Personalizadas**: nombre, categoría, icono, métricas con unidad, duración.
- **Registro manual** de cualquier actividad, vinculable a un plan.
- **Progreso**: resumen, frecuencia semanal, evolución mensual, objetivos cumplidos; fuerza (volumen semanal, series por grupo muscular, marcas, evolución por ejercicio con 1RM estimado); running (km semanales y mensuales, ritmo, mejores marcas, desnivel, rutas); boxeo; cardio y outdoor por deporte; cuerpo (peso con media de 7 días, medidas, comparación de fechas, fotos privadas).
- **Historial**: lista por meses, calendario, filtros por disciplina y fecha, búsqueda, ficha completa por disciplina, edición y borrado con confirmación.
- **Perfil**: datos, objetivos semanales y mensuales, tema oscuro/claro/sistema, sonidos, vibraciones, avisos, pantalla encendida, descanso por defecto, cuenta atrás, autopausa, precisión GPS, zona privada, exportar/importar/almacenamiento/borrar, privacidad e integraciones.

### Pendientes o limitadas (con alternativa)
- **Frecuencia cardíaca automática**: necesita HealthKit o un sensor BLE (módulo nativo). Hoy se puede introducir a mano en cardio.
- **Apple Health / Apple Watch / sincronización de entrenamientos**: arquitectura preparada, sin implementar.
- **Notificaciones push de mensajes**: no hay; los mensajes nuevos se ven al abrir la app.
- **Indicaciones por voz** durante la carrera: hay sonido y vibración por km; la voz requeriría `expo-speech`.
- **Copias cifradas**: el JSON no va cifrado; se advierte en la pantalla. Alternativa: cifrado con contraseña en una versión futura.
- **Live Activity / Dynamic Island** del temporizador: requiere una extensión nativa de widget.
- **Iconografía**: lucide (lineal y consistente) en lugar de SF Symbols, para que la vista previa web y el iPhone sean idénticos.
- **iPad**: desactivado (`supportsTablet: false`); orientación vertical.

## 8. Datos de ejemplo
La app no trae sesiones inventadas. Lo precargado es: ejercicios, las tres rutinas, la semana base (aplicada a la semana actual y las 3 siguientes), 5 objetivos semanales de ejemplo del documento y 3 protocolos HIIT. Todo editable o borrable.
