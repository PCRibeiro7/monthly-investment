import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
    root: 'netlify-site',
    base: './',
    plugins: [react()]
});
