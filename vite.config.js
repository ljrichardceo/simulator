import fs from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
    base: "https://ljrichardceo.github.io/simulator",
    build: {
        sourcemap: true
    }
});
