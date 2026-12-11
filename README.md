# Gestión Asistencia UCO - Frontend

Aplicativo web institucional desarrollado en **Angular (Standalone Components, Signals & Reactive Architecture; versión en `package.json`)** para la gestión y control de asistencias, oferta académica, gobernanza curricular y auditoría de la **Universidad Católica de Oriente (UCO)**.

Las Historias de Usuario vigentes y su estado están en `AsistenciasUCO-Infra/docs/user-stories/HU-CATALOG.md` (fuente única).

---

## 🚀 Características Principales

1. **Arquitectura 100% Reactiva basada en Signals**:
   - Actualizaciones de estado en tiempo real por SSE, sin sondeo de red (regla 8A: prohibido sondear el servidor con `setInterval`/`timer`). Excepción documentada: relojes locales que no hacen llamadas de red (p. ej. el refresco de 60 s del panel `overview` y el re-armado de la ventana de toma).
   - Derivación precisa de métricas visuales mediante `computed()`.
   - Simulación desacoplada en memoria (mocks) para pruebas sin backend ni base de datos; está desactivada por defecto (`useMocks` es `false`) y se activa con `USE_MOCKS=true` en `public/assets/env.js`.

2. **Gobernanza Multirrol con Guards Estrictos**:
   - `ADMINISTRADOR`: Gestión de decanos, sedes, espacios físicos, facultades, áreas de conocimiento, parámetros globales, auditoría y simulador de cierre semestral masivo.
   - `DECANO`: Supervisión de coordinadores, consulta y detalle de grupos de la facultad, cronograma de sesiones, estructura física/académica y períodos lectivos.
   - `COORDINADOR`: Gestión de docentes adscritos, planes de estudio (mallas curriculares por semestres y asignaturas), períodos académicos, directorio institucional de estudiantes, matrícula por grupo y aprobación de solicitudes de cupo. *(Excluido estrictamente de la toma de asistencia)*.
   - `DOCENTE`: Horarios semanales, gestión de grupos y cupos máximos, tablero de control de asistencia con el historial y cronograma de sesiones (cada sesión con su menú «Acciones»: tomar asistencia, QR/PIN, detalles, ajustar horario y cancelar) con atajos de teclado y resolución de reclamos justificados con soportes. Es el único rol con acceso a `/app/asistencia`.
   - `ESTUDIANTE`: Consulta de horarios, seguimiento de materias inscritas con porcentaje acumulado de fallas, radicación de reclamos categorizados (`SALUD`, `CALAMIDAD`, `ACADEMICA`, `LABORAL`, `OTRA`) con adjuntos y solicitud de inscripción a cupos extemporáneos.

3. **Experiencia de Usuario Institucional y Alta Densidad**:
   - **Navegación a Pantalla Completa**: Eliminación de modales invasivos; las vistas secundarias, formularios y detalles se cargan en vistas completas con botones explícitos de retorno (`← Volver`).
   - **Avatares Deterministas**: Generación automática de avatares con la letra inicial del nombre y paleta cromática armónica de la UCO (sin URLs externas ni fotos de prueba).
   - **Tablas y paginación**: los listados usan `app-tabla-datos` con paginación en el servidor (`pagina`/`tamano`, `ApiPageResponse`). `paginarEnCliente` existe solo dentro de `tabla-datos` y no debe usarse desde las vistas.
   - **Estandarización de Ancho**: Diseño fluido y responsivo en todas las pantallas (`space-y-6 animate-fade-in`), adaptado tanto a monitores de escritorio como a dispositivos móviles.

4. **Identidad visual UCO (Manual de diseño institucional UCO v8.0, incorporado el 2026-11-19)**:
   - **Origen (diseño UCO, no "Aurora"):** `src/styles/uco-tokens.css` copia tal cual los tokens oficiales del manual (`--uco-verde #008b50`, `--uco-amarillo #ffca00`, `--uco-azul #1d3475`, `--uco-verde-oscuro #024426`, `--uco-turquesa #04b5ac`, `--uco-naranja #e28210` y sus colores de texto). `src/styles.css` (`@theme`) sigue siendo la única fuente de verdad de las clases y referencia esos tokens con `var()`.
   - **Escalas:** `primary` = verde (500 oficial; texto blanco solo desde 600), `accent`/`warning` = amarillo (con texto negro), `danger` = naranja (sin rojo; sobre naranja sólido el texto es negro), `info` = azul, `category` = turquesa. Asistencia: presente verde, ausente naranja, excusa azul, riesgo amarillo, inactivo gris.
   - **Tipografía autoalojada:** Montserrat para títulos (`font-serif` / `font-titulos`) y Poppins para el texto (`font-sans`), con `@fontsource` (sin CDN).
   - **Foco visible:** anillo de 2px en verde con separación de 2px; amarillo sobre superficies verde oscuro (`foco-sobre-oscuro`).
   - **Contraste WCAG 2.1 AA:** `npm run lint:tokens` incluye `scripts/check-contraste-wcag.mjs`, que falla si un par fondo/texto queda por debajo de 4.5:1 (3:1 para texto grande y foco).
   - El logo y el favicon (`public/logo.svg`, `public/favicon.svg`) siguen pendientes; no cambian con este ajuste.
5. **Listados en tablas y espaciado compacto (2026-11-19)**:
   - Los listados que crecen con los datos (facultades, festivos, planes, asignaturas, grupos, padrón, justificaciones, reclamos, alertas, historial de sesiones...) se muestran en tablas con `<app-tabla-datos>` (`src/app/shared/components/tabla-datos`): cabecera fija al desplazar, ancho mínimo con desplazamiento horizontal en pantallas angostas (el texto no se encoge), filas de esqueleto que conservan la altura mientras carga, estado como etiqueta de color y paginación de 15 por defecto (15/30/50). Siguen como tarjetas los conjuntos pequeños o con tope y algunas vistas a propósito (Mis materias del estudiante, panel del estudiante, acordeón de materias matriculadas, árbol de la estructura del decano, toma de asistencia y su vista móvil).
   - Espaciado compacto en toda la app: contenido principal `p-3 sm:p-4 lg:p-6`, secciones `space-y-4`, tarjetas `superficie p-4`, encabezado de página más bajo y tarjetas KPI más cortas. Detalle en `docs/sistema-diseno-tokens.md`.

---

## 📂 Estructura del Proyecto

```text
src/app/
├── core/
│   ├── guards/              # RoleGuard, AuthGuard
│   ├── interceptors/        # AuthInterceptor, ErrorInterceptor
│   ├── mocks/               # Datos simulados para demostración completa (role-management, users, courses)
│   ├── models/              # Interfaces tipadas (Zero 'any')
│   │   ├── api-response.model.ts
│   │   ├── attendance.model.ts
│   │   ├── course.model.ts
│   │   ├── role-management.model.ts  # Sedes, Espacios, Facultades, Planes, Solicitudes, Parámetros
│   │   └── user.model.ts
│   └── services/            # Servicios reactivos con Signals
│       ├── admin-management.service.ts
│       ├── attendance-claim.service.ts
│       ├── attendance.service.ts
│       ├── auth.service.ts
│       ├── coordinator-management.service.ts
│       ├── course.service.ts
│       ├── dean-management.service.ts
│       ├── session.service.ts
│       └── student-management.service.ts
├── features/
│   ├── admin/
│   │   ├── admin-catalogs/  # HU147-155, HU161-167 (Sedes, Aulas, Facultades, Áreas)
│   │   ├── admin-decanos/   # HU105-112 (Gestión y Asignación de Decanos)
│   │   └── admin-system/    # HU168-174 (Parámetros, Auditoría, Cierre Masivo)
│   ├── attendance/          # Tablero de Toma de Asistencia (AN, SJC, EX, QR, Atajos)
│   ├── auth/                # Login institucional y selector de simulador
│   ├── coordinator/
│   │   ├── coordinator-docentes/     # HU067-073 (Docentes adscritos)
│   │   ├── coordinator-students/     # HU050-054, HU156-160 (Directorio, Matrícula, Cupos)
│   │   └── coordinator-study-plans/  # HU074-083, HU096-098 (Planes de estudio, Mallas, Períodos)
│   ├── dashboard/           # Overview / Panel Principal adaptativo por rol
│   ├── dean/
│   │   ├── dean-coordinadores/       # HU099-104 (Coordinadores de Programa)
│   │   └── dean-faculty/             # Supervisión de Grupos, Estructura de Facultad y Calendario
│   ├── profile/             # Expediente del usuario (Modo Consulta / Modo Edición)
│   ├── student/
│   │   ├── student-courses/          # Mis Materias, Detalle Sesiones, Reclamos y Cupos
│   │   └── student-schedule/         # Grilla Horaria Semanal del Estudiante
│   └── teacher/
│       ├── teacher-claims/           # Bandeja de Resolución de Novedades y Justificaciones
│       ├── teacher-grupos/           # HU043-049, HU055-058 (Grupos, Aforo, Sesiones Extraordinarias)
│       └── teacher-schedule/         # Horario Semanal del Docente
├── layouts/                 # DashboardLayout con Sidebar colapsable y selector de roles Mock
└── shared/
    ├── components/          # Botones, Cards, Badges, Avatares, Formularios y Paginación
    └── ui/                  # Toast notification service y componentes reutilizables
```

---

## 🗺️ Mapa de Rutas del Sistema

La tabla es orientativa. La fuente vigente de rutas y roles es `AsistenciasUCO-Infra/docs/architecture/rutas-por-rol.md` (verificada por `infra.ps1 verify`) y `src/app/app.routes.ts`.

| Ruta | Roles Autorizados | Descripción |
| :--- | :--- | :--- |
| `/login` | Público | Autenticación institucional con credenciales UCO. |
| `/app/dashboard` | Todos | Panel principal bento personalizado según el rol del usuario. |
| `/app/perfil` | Todos | Consulta y edición de datos personales (nombre, teléfono, correo alternativo). |
| `/app/asistencia` | Docente | Control de asistencia en aula física con atajos de teclado y estados. |
| `/app/admin/decanos` | Administrador | Asignación y activación de decanos por facultad. |
| `/app/admin/catalogos`| Administrador | Gestión de sedes (Rionegro, Medellín, La Ceja), aulas, laboratorios y áreas temáticas. |
| `/app/admin/sistema` | Administrador | Parámetros de fallas, logs de auditoría por IP y simulador de cierre semestral. |
| `/app/decano/facultad`| Decano | Supervisión de grupos de la facultad, sesiones, aforo y vigencias lectivas. |
| `/app/decano/coordinadores`| Decano | Designación de coordinadores de programa académico. |
| `/app/coordinador/docentes`| Coordinador | Gestión del cuerpo docente adscrito al programa. |
| `/app/coordinador/planes-estudio`| Coordinador | Creación de planes curriculares, asignaturas, créditos y períodos académicos. |
| `/app/coordinador/estudiantes`| Coordinador | Directorio de alumnos, matrícula manual por grupo y aprobación de solicitudes. |
| `/app/docente/grupos`| Docente | Apertura y edición de grupos, cupo máximo y sesiones extraordinarias. |
| `/app/docente/horarios`| Docente | Distribución semanal de horas de clase presenciales. |
| `/app/docente/reclamos`| Docente | Resolución de inasistencias con revisión de soportes documentales. |
| `/app/estudiante/materias`| Estudiante | Historial de asistencias por sesión, radicación de reclamos y solicitud de cupos. |
| `/app/estudiante/horarios`| Estudiante | Calendario semanal de asignaturas matriculadas. |

---

## 🛠️ Tecnologías Utilizadas

- **Framework**: Angular con Standalone Components y builder `@angular/build` (versiones exactas en `package.json`).
- **Gestión de Estado**: Signals (`signal`, `computed`, `effect`) nativas de Angular.
- **Estilos y Maquetación**: TailwindCSS + Paleta Institucional UCO (tonos verdes `primary`, acentos dorados `accent` y neutros cálidos `warm`).
- **Iconografía**: SVG puro embebido sin dependencias pesadas de terceros.
- **Pruebas Unitarias**: Vitest sobre jsdom con el builder `@angular/build:unit-test` (sin navegador); E2E con Playwright.

---

## ⚙️ Configuración y Ejecución

### Prerrequisitos
- **Node.js**: la versión que exige Angular está en la documentación de Angular para la versión de `package.json`; el `Dockerfile` y el CI indican la usada.
- **npm**: v10.0.0 o superior.

### 1. Instalación de dependencias
```bash
npm install
```

### 2. Ejecución en Modo Desarrollo (Simulador Mock opcional)
Por defecto `useMocks` es `false` (ver [`src/environments/environment.base.ts`](src/environments/environment.base.ts)) y la app usa el backend real. Para trabajar con el simulador, fija `window.env['USE_MOCKS'] = 'true'` en `public/assets/env.js` (el mock nunca se activa en producción). Con mocks se puede navegar, crear materias, matricular alumnos, registrar inasistencias y simular cierres semestrales sin encender el backend ni la base de datos:
```bash
npm start
# O alternativamente:
ng serve
```
Abre tu navegador en `http://localhost:4200/`. Con el backend simulado (`USE_MOCKS=true`), el rol se elige al iniciar sesión: escribe el correo de una cuenta de prueba (o el nombre del rol) en el formulario de ingreso. Para cambiar de rol, cierra la sesión y vuelve a entrar.

### 3. Compilación para Producción
```bash
npm run build
```
Genera los bundles optimizados en la carpeta `dist/gestio-asistencia-frontend/`.

### 4. Ejecución de Pruebas Automatizadas
```bash
npm run test:ci      # Vitest (jsdom) con cobertura Istanbul (LCOV en coverage/gestio-asistencia-frontend)
npm run verify       # lint de tokens, test:ci, gate realtime, checks de contrato/mensajes/matriz y build de producción
npm run e2e          # Playwright sobre el build e2e (backend simulado); ver playwright.config.ts
```

**Cobertura.** `angular.json` (`test.options.coverageThresholds`) aplica un gate global (sentencias 90, ramas 78, funciones 90, líneas 90) y `npm run coverage:realtime:check` aplica el gate propio de `src/app/core/realtime/**`. La meta del proyecto es 100 % en código nuevo (regla 18A); los gates son el mínimo.

### 5. Reglas de implementación
- **Textos de usuario:** el mensaje del backend (`mensajeUsuario`/`message`) manda cuando viene. Los textos locales de contingencia se obtienen solo con `mensajeUi('CODIGO')` (gate `npm run check:mensajes-ui`); no se escriben cadenas libres en componentes (regla 15A).
- **Autenticación:** el access token vive solo en memoria con Authorization Code + PKCE (`SECURITY_PROVIDER=baseline`, el predeterminado). El modo `legacy` es solo de laboratorio. Las cookies `HttpOnly` con CSRF son trabajo futuro (TD-110).
- **Tiempo real:** reactividad por SSE y Signals; no se sondea la red (ver 8A arriba).

### 6. Convertir specs escritos en Jasmine

Las pruebas usan la API de Vitest (`vi.fn`, `vi.spyOn`, `expect(...).toHaveBeenCalledWith`). Si llega un spec nuevo escrito con Jasmine
(`jasmine.createSpyObj`, `spyOn(...).and.returnValue`, `fakeAsync`), conviértelo con:

```bash
node scripts/convertir-specs-vitest.mjs src/app/ruta/al/archivo.spec.ts   # o una carpeta
```

El script ejecuta el esquema oficial de Angular y aplica los ajustes que este no resuelve (reloj simulado por prueba, objetos parciales
tipados como `MockedObject`, `lastCall` posiblemente indefinido, `withContext`). Lista al final lo que debe revisarse a mano. Antes de
cada prueba corre `src/test-setup.ts`, que restaura espías y reloj y declara en jsdom las API de navegador que faltan (portapapeles,
pantalla completa, `scrollIntoView`, `requestIdleCallback`).
