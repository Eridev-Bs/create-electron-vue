import { execSync } from 'node:child_process'
import { writeFile, mkdir, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'

const run = (cmd, cwd = process.cwd()) =>
  execSync(cmd, { stdio: 'inherit', cwd })

const projectName = process.argv[2] || 'mi-app'
const projectPath = path.resolve(process.cwd(), projectName)

const log = (m) => console.log(m)
const warn = (m) => console.warn(m)

// 1) Crear proyecto Vue con TS + Router + Pinia + Prettier
if (!existsSync(projectPath)) {
  log(`\n🟢 Creando proyecto Vue (TS + Router + Pinia + Prettier) en: ${projectPath}\n`)
  // Flags soportadas por create-vue:
  // --ts --router --pinia --prettier (--eslint si lo quisieras también)
  run(`npm create vue@latest ${projectName} -- --ts --router --pinia --prettier`)
} else {
  log(`\nℹ️ La carpeta ${projectName} ya existe; continuaré con la integración.\n`)
}

// 1.5) Instalar deps base del proyecto recién creado
log('\n📦 Instalando dependencias del proyecto base...\n')
run('npm install', projectPath)

// 2) Instalar dependencias de Electron
log('\n🔌 Instalando dependencias de Electron...\n')
run(
  'npm install -D electron vite-plugin-electron electron-builder concurrently wait-on cross-env',
  projectPath
)

// 3) Crear carpeta electron/ y archivos main/preload
const electronDir = path.join(projectPath, 'electron')
if (!existsSync(electronDir)) await mkdir(electronDir)

const mainPath = path.join(electronDir, 'main.ts')
const preloadPath = path.join(electronDir, 'preload.ts')

if (!existsSync(mainPath)) {
  await writeFile(
    mainPath,
    `import { app, BrowserWindow, ipcMain } from 'electron'
import path from 'node:path'

let win: BrowserWindow | null = null

const createWindow = () => {
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL)
    win.webContents.openDevTools({ mode: 'detach' })
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

ipcMain.handle('app:version', () => app.getVersion())
`
  )
}

if (!existsSync(preloadPath)) {
  await writeFile(
    preloadPath,
    `import { contextBridge, ipcRenderer } from 'electron'
contextBridge.exposeInMainWorld('api', {
  getVersion: () => ipcRenderer.invoke('app:version'),
})
`
  )
}

// 4) Typings para window.api (válido aunque el template tenga TS)
const typingsDir = path.join(projectPath, 'src/typings')
if (!existsSync(typingsDir)) await mkdir(typingsDir, { recursive: true })
const dtsPath = path.join(typingsDir, 'preload.d.ts')
if (!existsSync(dtsPath)) {
  await writeFile(
    dtsPath,
    `export {}
declare global {
  interface Window {
    api: {
      getVersion: () => Promise<string>
    }
  }
}
`
  )
}

// 5) Modificar/crear vite.config (ts/js/mts/mjs) para incluir electron()
const detectViteConfig = () => {
  const candidates = ['vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs']
  for (const f of candidates) {
    const p = path.join(projectPath, f)
    if (existsSync(p)) return p
  }
  return null
}

let vitePath = detectViteConfig()
if (!vitePath) {
  // Crear uno mínimo en TS si no existe (debería existir por create-vue --ts)
  vitePath = path.join(projectPath, 'vite.config.ts')
  await writeFile(
    vitePath,
    `import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
export default defineConfig({
  plugins: [vue()],
})
`
  )
}

let vite = await readFile(vitePath, 'utf8')

// Añadir imports si faltan
const hasElectronImport =
  vite.includes("vite-plugin-electron'") || vite.includes('vite-plugin-electron"')

if (!hasElectronImport) {
  vite = vite.replace(
    /import\s+\{\s*defineConfig\s*\}\s+from\s+['"]vite['"]\s*;?/,
    (m) =>
      `${m}
import electron from 'vite-plugin-electron'
import renderer from 'vite-plugin-electron/renderer'`
  )
}

// Insertar plugins electron() y renderer() si faltan
if (!vite.includes('vite-plugin-electron') || !vite.includes('renderer()')) {
  if (vite.match(/plugins\s*:\s*\[/)) {
    vite = vite.replace(
      /plugins\s*:\s*\[/,
      `plugins: [
    electron({
      main: { entry: 'electron/main.ts' },
      preload: { input: { preload: 'electron/preload.ts' } },
    }),
    renderer(),`
    )
  } else {
    vite = vite.replace(
      /export\s+default\s+defineConfig\(\{/,
      `export default defineConfig({
  plugins: [
    electron({
      main: { entry: 'electron/main.ts' },
      preload: { input: { preload: 'electron/preload.ts' } },
    }),
    renderer(),
  ],`
    )
  }
}

// Asegurar build.outDir = dist/renderer
if (!vite.includes('outDir') || !vite.includes('dist/renderer')) {
  if (vite.match(/build\s*:\s*\{/)) {
    if (!vite.includes('outDir') || !vite.includes('dist/renderer')) {
      vite = vite.replace(
        /build\s*:\s*\{([^}]*)\}/,
        (m, inner) =>
          `build: { ${inner.trim().length ? inner.trim() + ',' : ''} outDir: 'dist/renderer' }`
      )
    }
  } else {
    vite = vite.replace(
      /export\s+default\s+defineConfig\(\{/,
      `export default defineConfig({
  build: { outDir: 'dist/renderer' },`
    )
  }
}

await writeFile(vitePath, vite)

// 6) Ajustar package.json (scripts + build + main)
const pkgPath = path.join(projectPath, 'package.json')
const pkg = JSON.parse(await readFile(pkgPath, 'utf8'))

pkg.main = 'dist-electron/main/index.js'
pkg.scripts = Object.assign(
  {
    dev:
      'concurrently -k -r "vite" "wait-on tcp:5173 && cross-env VITE_DEV_SERVER_URL=http://localhost:5173 electron ."',
    build: 'vite build && electron-builder',
    start: 'electron .',
    format: pkg.scripts?.format || 'prettier --write .'
  },
  pkg.scripts || {}
)

pkg.build = Object.assign(
  {
    appId: 'cl.benja.app',
    productName: 'App',
    files: ['dist/**', 'dist-electron/**', 'package.json'],
    directories: { output: 'release' },
    extraMetadata: { main: 'dist-electron/main/index.js' },
    win: { target: ['nsis'] },
    mac: { target: ['dmg'] },
    linux: { target: ['AppImage'] }
  },
  pkg.build || {}
)

await writeFile(pkgPath, JSON.stringify(pkg, null, 2))

// 7) Demo en App.vue (si es el template base, lo actualizamos)
const appVue = path.join(projectPath, 'src/App.vue')
if (existsSync(appVue)) {
  const content = await readFile(appVue, 'utf8').catch(() => '')
  if (!content || content.split('\n').length < 40) {
    await writeFile(
      appVue,
      `<script setup lang="ts">
import { ref, onMounted } from 'vue'
const version = ref('—')
onMounted(async () => {
  // @ts-ignore
  version.value = await window.api.getVersion()
})
</script>

<template>
  <main style="padding:2rem">
    <h1>Vue + Electron ✅</h1>
    <p>Versión de la app: {{ version }}</p>

    <hr style="margin: 2rem 0" />

    <RouterLink to="/">Home</RouterLink> |
    <RouterLink to="/about">About</RouterLink>
    <RouterView />
  </main>
</template>
`
    )
  } else {
    warn('ℹ️ App.vue ya tiene contenido; no lo sobrescribo.')
  }
}

console.log(`\n✅ Proyecto listo con Vue (TS + Router + Pinia + Prettier) + Electron
📂 Ubicación: ${projectPath}

Siguiente:
  cd ${projectName}
  npm run dev   # Inicia Vue + Electron con HMR
  npm run build # Crea instaladores en release/
`)
