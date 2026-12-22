# Arquitectura de ORVIA

## Objetivo

ORVIA es una aplicación móvil offline-first, sin registro obligatorio ni servicios remotos.

## Capas

- `App.tsx`: navegación inferior, pantallas y coordinadores de funciones.
- `src/database.ts`: esquema SQLite, migración inicial y operaciones CRUD.
- `src/components.tsx`: componentes visuales reutilizables.
- `src/theme.ts`: tokens de color y espaciado.
- `src/notifications.ts`: permisos y recordatorios locales.
- `assets/`: recursos gráficos.

## Datos

SQLite conserva las entidades principales. Los documentos se copian a `documentDirectory/orvia-documents`. Los borrados usan `deleted_at`, conservando una papelera recuperable.

## Exportación

- XLSX se genera en caché y se comparte mediante el selector nativo.
- ZIP incluye manifiesto, datos JSON y archivos de documentos.
- No se utiliza cifrado, telemetría ni servicios externos.

## Seguridad futura

La arquitectura separa servicios y datos locales para incorporar PIN, biometría y cifrado de backups. La protección criptográfica no debe utilizar primitivas propias.

## Android

Las notificaciones usan canales de alta importancia. Las alarmas exactas y persistentes requieren permisos Android y deben validarse en un dispositivo real. Los fabricantes pueden bloquear ejecución en segundo plano; ORVIA muestra la limitación y mantiene una alternativa mediante notificaciones.
