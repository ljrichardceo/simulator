import fs from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
    base: "/",
    build: {
        sourcemap: true
    }
});
