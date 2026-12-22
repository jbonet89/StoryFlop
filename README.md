# StoryFlop

![StoryFlop](public/og.png)

**Scrum Poker en tiempo real para equipos ágiles.**

StoryFlop permite preparar historias, estimarlas de forma colaborativa y alcanzar consenso en una mesa compartida. No requiere registro: cada participante entra mediante un enlace, elige un avatar y puede votar u observar cada ronda.

## Funcionalidades

- Salas privadas mediante códigos de invitación no secuenciales.
- Votación privada hasta que el organizador revela las cartas.
- Participantes votantes u observadores, configurables en cada ronda.
- Sincronización en tiempo real de miembros, tareas, votos y reacciones.
- Backlog editable con título, descripción, URL y orden personalizado.
- Histórico de rondas y cambios de estimación por tarea.
- Resultados con media, mediana, distribución y detección de consenso.
- Reacciones rápidas entre participantes.
- Identidad anónima persistente y avatares predefinidos.
- Interfaz responsive y accesible.
- Landing indexable en español, inglés, francés, italiano, alemán, portugués, catalán, euskera y ruso; las salas usan inglés como respaldo cuando falta una traducción operativa.

## Guía de interfaz

- Utiliza etiquetas de acción claras, sin flechas ni fechas en enlaces y botones. Mantén esta pauta en todos los idiomas.

## Tecnologías

- [Next.js](https://nextjs.org/) y React
- TypeScript
- [Supabase](https://supabase.com/) Auth, PostgreSQL y Realtime
- TanStack Query
- next-intl
- Vitest y Playwright

## Requisitos

- Node.js 22.13 o superior
- pnpm
- Un proyecto de Supabase
- Supabase CLI para aplicar las migraciones

## Instalación local

```bash
git clone https://github.com/jbonet89/StoryFlop.git
cd StoryFlop
pnpm install
cp .env.example .env.local
```

Configura `.env.local`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=TU_CLAVE_PUBLICA_ANON
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Activa **Anonymous Sign-Ins** en **Supabase → Authentication → Providers**. Después vincula el proyecto y aplica el esquema:

```bash
supabase login
supabase link --project-ref TU_PROJECT_REF
supabase db push
```

Inicia la aplicación:

```bash
pnpm dev
```

Abre [http://localhost:3000](http://localhost:3000).

> No expongas una `SUPABASE_SERVICE_ROLE_KEY` en el navegador ni uses el prefijo `NEXT_PUBLIC_` para claves privadas.

## Comprobaciones

```bash
pnpm lint
pnpm typecheck
pnpm i18n:validate
pnpm test
pnpm build
```

Las pruebas E2E multiusuario requieren un proyecto Supabase de pruebas configurado en `.env.local`:

```bash
RUN_SUPABASE_E2E=1 pnpm test:e2e
```

No ejecutes las pruebas E2E contra datos de producción.

## Despliegue en Vercel

1. Importa el repositorio en Vercel.
2. Mantén el preset de Next.js y `pnpm build` como comando de construcción.
3. Configura las tres variables públicas mostradas anteriormente.
4. Configura `NEXT_PUBLIC_SITE_URL=https://storyflop.com` como URL pública canónica de la aplicación.
5. Añade las URL de producción y preview a las URL permitidas en Supabase.
6. Aplica cualquier migración pendiente con `supabase db push`.

## Arquitectura

```text
app/                      Rutas, estilos y proveedores globales
components/               Componentes compartidos
features/rooms/           Acceso a salas, estado y Realtime
features/room/components/ Mesa, jugadores, tareas, votos y resultados
i18n/ y messages/         Configuración y catálogos de idiomas
lib/                      Tipos, validaciones y lógica de dominio
supabase/migrations/      Esquema, RLS y funciones transaccionales
tests/ y e2e/             Pruebas unitarias y de navegador
```

Las escrituras sensibles se realizan mediante funciones PostgreSQL `SECURITY DEFINER` que obtienen la identidad desde `auth.uid()`. Las políticas RLS impiden consultar los votos de otros participantes antes de revelar una ronda.

## Privacidad y mantenimiento

StoryFlop utiliza autenticación anónima de Supabase. Las migraciones activan Supabase Cron (`pg_cron`) y configuran automáticamente la política de conservación:

- las reacciones se eliminan pasados 15 minutos;
- las salas sin actividad funcional durante 14 días se eliminan junto con sus datos vinculados;
- los usuarios anónimos huérfanos se eliminan después de un margen de seguridad de 15 días;
- el historial técnico de ejecuciones Cron se conserva durante 30 días.

Los cambios de tarjetas, rondas, votos, participación y miembros cuentan como actividad. Presence, las reacciones y las ediciones de perfil no prolongan la vida de una sala. Los jobs pueden supervisarse en **Supabase → Integrations → Cron → Jobs**.

## Propuestas y soporte

La página `/sobre-storyflop#proponer-mejora` recibe ideas e incidencias sin registro. El menú de todas las salas incluye un enlace que abre el formulario en otra pestaña y conserva el idioma.

Configura `SUPABASE_SERVICE_ROLE_KEY` exclusivamente en el servidor y aplica la migración `20261017180143_feedback_submissions.sql`. El endpoint `/api/feedback` valida origen, tamaño y contenido, y limita a cinco mensajes por dirección de origen por hora mediante una huella HMAC. La tabla y la función de envío no son accesibles para `anon` ni `authenticated`.

Jaume puede revisar los mensajes en **Supabase → Table Editor → feedback_submissions**. No se envían correos automáticos: el correo opcional permite responder manualmente. La limpieza diaria elimina las huellas tras un día y los mensajes tras 24 meses. `scripts/verify-feedback.sql` comprueba permisos, restricciones y el límite dentro de una transacción que revierte todos sus mensajes de prueba.

## Estado del proyecto

El proyecto está en desarrollo activo. Antes de utilizarlo en producción, revisa las políticas de conservación de datos, límites de Supabase y disponibilidad legal del nombre de marca para tu jurisdicción.


## Recursos y métricas editoriales

Las seis guías, demo y plantilla están disponibles en los nueve idiomas. Consulta [la revisión de segunda fase](docs/phase-two-review.md) para rutas, eventos, privacidad y estado de AdSense/Search Console.

La medición agregada requiere `SUPABASE_SERVICE_ROLE_KEY` en el servidor y la migración `20261017182914_resource_usage_daily.sql`. No publicar esta clave en el navegador. Informe del propietario: `node scripts/resource-usage-report.mjs 30`. Auditoría pública: `node scripts/audit-resource-site.mjs https://storyflop.com`. Para probar contra un servidor local alternativo, configurar `PLAYWRIGHT_BASE_URL`.


## Publicidad de portada

Adsterra está desactivado por defecto, incluidos el aviso y las preferencias. Para reactivarlo, establece `NEXT_PUBLIC_ADSTERRA_ENABLED=true` y vuelve a desplegar. La integración requiere consentimiento y se limita a la portada y al formulario previo a una sala. Consulta [formatos, consentimiento y pruebas locales](docs/adsterra-integration.md).
