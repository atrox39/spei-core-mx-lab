# SPEI Core MX Lab (Monorepo)

Laboratorio de arquitectura híbrida para simular un “core” participante SPEI:

- **Backend HTTP (Node.js + Express)**: expone el endpoint REST y actúa como proxy.
- **Core residente (GnuCOBOL)**: proceso persistente en RAM, comunica por `stdin/stdout`.
- **Puente C (ODBC)**: acceso a **IBM DB2** vía `sql.h/sqlext.h` usando el driver ODBC de IBM en Windows.
- **DB2 en Docker**: base de datos reproducible para el laboratorio.

Este repo está organizado como **monorepo** con **pnpm workspaces** + **Turborepo**.

## Requisitos

### Sistema

- Windows (recomendado; el core se compila nativamente en Windows)
- Docker Desktop (para levantar DB2)

### Toolchain COBOL/C (Windows)

- MSYS2 MinGW 64-bit (msys64) con toolchain para compilar C
- GnuCOBOL (cobc) disponible en tu PATH dentro del entorno de compilación
- ODBC 64-bit + IBM DB2 ODBC Driver instalado en Windows (Data Server Driver)

### Node.js

- Node.js (ESM)
- pnpm `11.x`

## Herramientas para probar el entorno en local

### Docker (DB2)

- Docker Desktop
- `docker` / `docker compose` disponibles en tu terminal
- Puerto local `50000` libre (DB2 expone `50000:50000`)

### IBM DB2 Data Server Driver (Windows)

Para que el puente C se conecte a DB2, necesitas el driver ODBC de IBM instalado en Windows.

Antes de intentar la validación, ejecuta el setup del driver:

```powershell
cd "C:\Program Files\IBM\IBM DATA SERVER DRIVER\bin"
.\db2cli.exe install -setup
```

Después, valida que el driver y la conectividad estén bien (sin pasar por el core) usando `db2cli.exe`:

```powershell
cd "C:\Program Files\IBM\IBM DATA SERVER DRIVER\bin"
.\db2cli.exe validate -database BLUDB:127.0.0.1:50000 -connect -user db2inst1 -passwd PasswordBancario2026
```

Si esto responde `[SUCCESS]`, el driver y la ruta de red hacia el contenedor DB2 están correctos.

### MSYS2 / MinGW / Make

El core se compila con `cobc` y enlaza contra `odbc32` (Windows). Se recomienda:

- MSYS2 MinGW 64-bit
- GNU Make (`make`) desde el mismo entorno donde esté disponible `cobc`

## Estructura del repo

- `apps/backend`: backend Express (JS, ESM)
  - Entrada: [apps/backend/src/server.js](file:///c:/Users/carli/Developer/cobol/apps/backend/src/server.js)
  - Ruta SPEI: [apps/backend/src/routes/spei.js](file:///c:/Users/carli/Developer/cobol/apps/backend/src/routes/spei.js)
  - Proceso core: [apps/backend/src/core/coreProcess.js](file:///c:/Users/carli/Developer/cobol/apps/backend/src/core/coreProcess.js)
- `packages/core`: core COBOL+C
  - COBOL: [packages/core/spei_core.cbl](file:///c:/Users/carli/Developer/cobol/packages/core/spei_core.cbl)
  - C bridge: [packages/core/db2_bridge.c](file:///c:/Users/carli/Developer/cobol/packages/core/db2_bridge.c)
  - Makefile: [packages/core/Makefile](file:///c:/Users/carli/Developer/cobol/packages/core/Makefile)
- Infra DB2 (raíz)
  - Compose: [docker-compose.yml](file:///c:/Users/carli/Developer/cobol/docker-compose.yml)
  - Schema: [schema.sql](file:///c:/Users/carli/Developer/cobol/schema.sql)
  - Migración: [Makefile](file:///c:/Users/carli/Developer/cobol/Makefile)

## Comandos principales

Instala dependencias en la raíz:

```powershell
pnpm install
```

### 1) Migrar DB2 (Docker)

Este comando asegura que exista el contenedor `db2_banco` (si no existe lo crea), lo inicia si está detenido y ejecuta el `schema.sql`.

```powershell
pnpm migrate
```

### 2) Compilar el core (COBOL + C) a `bin/`

Genera el ejecutable:

`packages/core/bin/spei_core.exe`

```powershell
pnpm build
```

### 3) Levantar el backend

```powershell
pnpm --filter backend dev
```

Backend por defecto:

- URL: `http://localhost:4020`

## API

### POST `/v1/spei/outbound`

**Body (JSON)**

```json
{
  "originClabe": "012180001234567890",
  "destinationClabe": "012180009876543210",
  "amount": 1500.0
}
```

**PowerShell**

```powershell
Invoke-RestMethod -Uri "http://localhost:4020/v1/spei/outbound" `
  -Method Post `
  -ContentType "application/json" `
  -Body '{"originClabe":"012180001234567890","destinationClabe":"012180009876543210","amount":1500.00}'
```

**Respuestas (resumen)**

- `200` (liquidada): `status: "SETTLED"`, `banxicoCode: "00"`, `remainingBalanceDb2`
- `400` (devuelta): `status: "RETURNED"`, `banxicoCode: "H1" | "05"`, `reason`, `currentBalanceDb2`
- `404` (no existe cuenta origen): `status: "REJECTED"`, `banxicoCode: "H2"`
- `503` (core ocupado): cuando el core está procesando otra petición
- `500` (infra): error del core o conexión a DB2

## Flujo interno (alto nivel)

1. El backend valida CLABE (18 chars) y arma un frame fijo:
   - `originClabe(18) + destinationBank(3) + amountCents(10)`
2. El backend envía el frame al proceso COBOL por `stdin`.
3. COBOL llama a `execute_db2_transaction` (C) para consultar saldo y aplicar reglas.
4. COBOL responde por `stdout` con el prefijo `COBOL_SPEI_RESP:`.

## Notas importantes

### Concurrencia

El backend mantiene el core como proceso residente, pero el puente actual está diseñado para **1 request en vuelo**. Si llega otra solicitud mientras hay una pendiente, responde `503`.

### Precisión de dinero

El frame usa **centavos** como texto de ancho fijo (`amountCents`), y el puente C convierte a `double` para la operación. Para un entorno productivo conviene evitar `double` para dinero.

### Docker Compose y directorio

`pnpm migrate` termina invocando el `make migrate` en la raíz, donde viven `docker-compose.yml` y `schema.sql`.

## Seguridad

Este es un laboratorio. Aun así:

- No publiques este repositorio con credenciales reales.
- El connection string a DB2 está embebido en el puente C.
- El SQL se arma por string (no prepared statements). No es un patrón recomendado para producción.

## Documentos de referencia del lab

- Guía operativa: [CLAUDE.md](file:///c:/Users/carli/Developer/cobol/CLAUDE.md)
- Contexto/guardrails: [AGENT.md](file:///c:/Users/carli/Developer/cobol/AGENT.md)
