import fs from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
    build: {
        sourcemap: true
    },
    server: {
        host: "localhost",
        port: 8080,
        https: {
            key: fs.readFileSync('./security/localhost+4-key.pem'),
            cert: fs.readFileSync('./security/localhost+4.pem'),
        },
    },
});
