# Create Vue + Electron (TS + Router + Pinia + Prettier)

Script “todo en uno” para crear un proyecto **Vue 3 + TypeScript** con **Vue Router**, **Pinia**, **Prettier** y **Electron** (main + preload, HMR, empaquetado con electron-builder) en **un solo comando**.

## 🚀 ¿Qué hace?

1. Ejecuta `npm create vue@latest` con flags: `--ts --router --pinia --prettier`.
2. Instala dependencias del proyecto.
3. Agrega Electron:
   - `electron/main.ts` (proceso principal)
   - `electron/preload.ts` (puente seguro con `contextIsolation: true`)
   - typings para `window.api`
   - integra `vite-plugin-electron` y `renderer` en `vite.config`
   - scripts `dev`, `build`, `start` en `package.json`
   - config mínima de `electron-builder`
4. Deja un **demo IPC** en `App.vue` (muestra `app.getVersion()`).

## ✅ Requisitos

- **Node.js** 18+ (recomendado 20+).
- **npm** (viene con Node).
- Conexión a internet (para instalar paquetes).

## 📦 Instalación del script

Guarda el archivo con el nombre **`create-vue-electron.mjs`** en cualquier carpeta.

## ▶️ Uso

```bash
node create-vue-electron.mjs <nombre-del-proyecto>
```

Ejemplos:

```bash
node create-vue-electron.mjs mi-app
node create-vue-electron.mjs app-escritorio
```

## 🧪 Probar en desarrollo

```bash
cd <nombre-del-proyecto>
npm run dev
```

Abre tu app en **Electron** con recarga en caliente (HMR).

## 🏗️ Empaquetar ejecutable

```bash
npm run build
```

Genera artefactos en `release/` (NSIS para Windows, DMG para macOS, AppImage para Linux — según tu plataforma).

## 🗂️ Estructura resultante

```
<nombre-del-proyecto>/
├─ electron/
│  ├─ main.ts
│  └─ preload.ts
├─ src/
│  ├─ router/
│  ├─ stores/
│  ├─ typings/preload.d.ts
│  ├─ App.vue
│  └─ main.ts
├─ vite.config.ts
├─ package.json
└─ release/
```

## 🧰 Scripts disponibles

- `npm run dev` → Vite + Electron con HMR
- `npm run build` → build + electron-builder
- `npm start` → ejecuta build local
- `npm run format` → formatea código con Prettier

## 🔐 Seguridad

- `contextIsolation: true`
- `nodeIntegration: false`
- IPC expuesto de forma controlada por preload

## 💡 Personalización

Edita `package.json` → `build` para cambiar `appId` y `productName`.

## 🩺 Troubleshooting

- Si pantalla en blanco en build → revisa `loadFile` y `outDir` en vite.config.
- Si falla dependencias → borra `node_modules` y `package-lock.json`, reinstala.
- Si puerto ocupado → cambia puerto en scripts.dev y en `VITE_DEV_SERVER_URL`.

