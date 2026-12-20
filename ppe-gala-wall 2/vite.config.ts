import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// VITE_BASE is set by the GitHub Action to "/<repo-name>/"; locally it stays "/"
export default defineConfig({ base: process.env.VITE_BASE || '/', plugins: [react()] })
