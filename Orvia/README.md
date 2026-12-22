# ORVIA

**Tu vida, en orden.**

ORVIA es una aplicación móvil personal offline-first para organizar tareas, agenda, trámites, documentos, notas, finanzas y estadísticas. Está construida con Expo, React Native y TypeScript.

## Requisitos

- Windows 10/11
- Node.js 20 o superior
- Android Studio / SDK de Android para compilación física
- JDK 17 recomendado

## Inicio rápido

```powershell
cd C:\ruta\al\proyecto\Orvia
npm install
npm run web
```

Para abrir en Android:

```powershell
npx expo run:android
```

Se necesita un emulador configurado o un teléfono conectado por USB con Depuración USB habilitada.

## Comandos

- `npm start`: inicia Metro.
- `npm run web`: inicia la vista web de desarrollo.
- `npm run android`: inicia Expo para Android.
- `npm run typecheck`: valida TypeScript.
- `npm run export-apk`: prepara un build Android local con Gradle tras generar los proyectos nativos.

## Persistencia

ORVIA usa SQLite mediante `expo-sqlite`. Las tablas creadas son tareas, trámites, notas, finanzas, documentos, configuración e historial. Los archivos adjuntos se copian al almacenamiento administrado por la aplicación.

## Funciones implementadas

- Panel principal con datos reales.
- Tareas con fecha, hora, prioridad y estados.
- Agenda cronológica por fecha.
- Trámites jerárquicos básicos.
- Notas e bandeja rápida.
- Registro de gastos por moneda.
- Importación y captura de documentos.
- Buscador global offline.
- Estadísticas reales.
- Papelera y restauración.
- Configuración del nombre del usuario.
- Exportación XLSX y copias ZIP compartibles.
- Recordatorios locales y canales de notificación Android.

## Limitaciones conocidas

- Alarmas exactas, respaldo completo al reinicio y widgets requieren un development build/Android nativo y permisos reales del fabricante.
- Las restricciones de batería, inicio automático y pantalla completa dependen de Xiaomi/POCO/HyperOS y no pueden garantizarse por la aplicación.
- El escáner OCR avanzado y el calendario nativo aún no están incluidos.
- La restauración combina importación JSON cuando se implementa la selección de archivo; el archivo ZIP actual incluye datos y documentos, pero todavía requiere una interfaz completa de restauración.
- El entorno actual no dispone de Android SDK/ADB, por lo que no se afirmó ni generó un APK.
