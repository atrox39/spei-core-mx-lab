# Claude Developer Profile & Lab Operational Rules

This document specifies instructions, commands, code style rules, and verification procedures for Claude (via Cline, Cursor, or Anthropic API integrations) working on the SPEI Core MX Lab.

## 1. Direct Build & Run Commands

```powershell
# Build/Compile the Hybrid Core (Generates packages/core/bin/spei_core.exe via MSYS2)
pnpm build

# Start the Express.js proxy middleware (Port 4020)
pnpm --filter backend dev

# Clean database and re-run SQL Schema migration script
pnpm migrate
```

## 2. Code Style & Technical Requirements

### COBOL (`.cbl`)
*   **Format:** Modern Free Format (`>>SOURCE FORMAT IS FREE` on line 1).
*   **Comments:** Explicitly use `*>\` for comments. Never place text or symbols in columns 1-6.
*   **Variables:** Alphanumeric fields must map to fixed lengths (`PIC X(N)`). Numeric fields must be explicit (`PIC 9(N)V9(02)`).
*   **Execution Flow:** Use `PERFORM Paragraph UNTIL Condition` for persistent loops. Avoid recursive calls.

### C Data Bridge (`.c`)
*   **ODBC Standard:** Use raw `sql.h` and `sqlext.h` handles (`SQLHENV`, `SQLHDBC`, `SQLHSTMT`).
*   **Connection Target:** Connection string must strictly point to `DRIVER={IBM DB2 ODBC DRIVER - IBMDBCL1}` matching the local Windows 64-bit Registry initialization copy.
*   **Memory Management:** Every opened statement must explicitly invoke `SQLFreeHandle` and `SQLDisconnect` to prevent memory leaks inside the resident executable thread.

### JavaScript / Node.js (`.js`)
*   **Module System:** Modern ECMAScript Modules (`import/export`). Ensure `"type": "module"` remains in `package.json`.
*   **Process Management:** Use `child_process.spawn` instead of `execFile` to keep the Core persistent in the RAM buffer.
*   **Communication:** Interface via standard stream writes (`stdin.write`) ending with a newline break (`\n`).

## 3. Verification & Troubleshooting Runbook

### Connection Failures (`SQL30081N` / `SQL30082N`)
If the system drops a communication or authentication error, execute the native IBM utility to isolate the network layer:
```powershell
cd "C:\Program Files\IBM\IBM DATA SERVER DRIVER\bin"
.\db2cli.exe validate -database BLUDB:127.0.0.1:50000 -connect -user db2inst1 -passwd PasswordBancario2026
```
*   If this returns `[SUCCESS]`, the database is clean. Re-verify the compiler string linkage inside `db_driver.c`.
*   If this returns `[SUCCESS]`, the database is clean. Re-verify the compiler string linkage inside `packages/core/db2_bridge.c`.
*   If it returns password errors, re-run `pnpm migrate` to recreate the DB2 container and re-apply `schema.sql`.

### Record Mismatch (`H2:CUENTA_INEXISTENTE`)
*   Validate that your SQL table has exact string values matching the mock CLABE (`012180001234567890`).
*   Ensure your `sprintf` commands inside `packages/core/db2_bridge.c` use strict truncation format masks (`'%.18s'`).

## 4. Local Test Verification payload

Use this layout to verify stack compliance via PowerShell:
```powershell
Invoke-RestMethod -Uri "http://localhost:4020/v1/spei/outbound" `
  -Method Post `
  -ContentType "application/json" `
  -Body '{"originClabe": "012180001234567890", "destinationClabe": "012180009876543210", "amount": 1500.00}'
```
Expected output signature: `{ "status": "SETTLED", "banxicoCode": "00", "remainingBalanceDb2": N }`.
