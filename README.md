# Fondo 111 · Tablero gerencial

Aplicación web para gerenciar el holding familiar como un fondo de inversión: vista consolidada del fondo, mapa de su estructura (socios, empresas, proyectos, acreedores y cómo se mueve el dinero), tablero financiero por proyecto con flujo de caja semanal, mensual, trimestral y anual, y vista de deuda y acreedores.

## Cómo está armada

- **Frontend:** React + Vite + TypeScript + Tailwind, gráficos con Recharts y mapa con React Flow.
- **Datos:** Supabase (Postgres). Todo dato financiero vive en la base, nunca en este repositorio.
- **Seguridad:** login con correo; solo entran los correos invitados (tabla `invitaciones`). Row Level Security en todas las tablas: miembros leen, admin/editor escriben, el rol anónimo no ve nada.

## Páginas

| Ruta | Qué muestra |
|---|---|
| `/` | El fondo de un vistazo: activos, deuda, patrimonio, cobertura, flujo libre 12 meses, distribución del capital, flujo proyectado por proyecto, asignación de capital, utilidad real vs proyectada, semáforo |
| `/mapa` | Mapa interactivo de la estructura del fondo y sus flujos |
| `/proyectos` | Portafolio por nivel (Nivel 1, Nivel 2, gastos generales) |
| `/proyectos/:id` | Tablero del proyecto: KPIs, flujo de caja por periodo, ingresos por línea, balance, deudas y carpeta |
| `/deuda` | Deuda por acreedor y proyecto, abonos en especie, costo financiero |

## Publicación
Cada push a `main` publica la app en GitHub Pages (`.github/workflows/deploy.yml`). En el repo: Settings › Pages › Source: GitHub Actions.

## Desarrollo

```bash
npm install
cp .env.example .env.local   # llena URL y publishable key de Supabase
npm run dev
```

### Vista local sin internet
Con `local-data/seed.json` (ignorado por git) se puede generar un solo HTML con los datos embebidos:

```bash
npx vite build --mode vista-local   # sale en dist-local/index.html
```

### Actualizar datos desde la Matriz
`scripts/matriz_a_json.py` lee la Matriz recalculada y produce `local-data/seed.json`.

## Base de datos
Las migraciones están en `supabase/migrations/`. Tablas: `centros`, `flujos` (proyectado y real por mes), `lineas_ingreso`, `balance`, `deudas`, `entidades` y `relaciones` (el mapa), `miembros`, `invitaciones`, `configuracion`.

## Tesorería

Página **Tesorería** (`/tesoreria`): caja real de cada banco cada lunes, programación de pagos semana a semana, proyección de las próximas 12 semanas, aprobaciones por empresa (solo el aprobador de cada empresa aprueba o rechaza) e importación del archivo de pendientes en Excel. Esquema en `supabase/migrations/20261215000001_tesoreria.sql`. Las empresas, cuentas, aprobadores y pagos viven solo en Supabase.
