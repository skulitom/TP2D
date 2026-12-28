import { defineConfig } from 'vite'

export default defineConfig({
  // Keep every URL relative so project Pages and custom domains work identically.
  base: './',
  // public/ is the archived Electron client, never ship it with the browser game.
  publicDir: 'static',
  build: { target: 'es2022' },
})
