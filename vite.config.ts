import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' lets the site work on GitHub Pages under /rsh-fashion/
export default defineConfig({ plugins: [react()], base: './' })
