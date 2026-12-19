import fs from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
    base: "/simulator/",
    build: {
        sourcemap: true
    }
});
