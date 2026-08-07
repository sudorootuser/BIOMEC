import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react({
      // Deshabilitar React Compiler de forma EXPLÍCITA
      // Usando las dos formas posibles para garantizar que funcione
      babel: {
        plugins: [],
        babelrc: false,
        configFile: false,
      },
      jsxRuntime: 'automatic'
    })
  ],
  server: {
    port: 5173
  },
  optimizeDeps: {
    exclude: ['@mediapipe/tasks-vision']
  },
  // Deshabilitar optimizaciones que pueden causar problemas
  build: {
    minify: false
  }
})