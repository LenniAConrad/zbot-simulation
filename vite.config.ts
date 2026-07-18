import { defineConfig } from 'vite'

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/zbot-simulation/' : '/',
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        'rack-pinion': 'rack-pinion.html',
        'radial-engine': 'radial-engine.html',
      },
    },
  },
})
