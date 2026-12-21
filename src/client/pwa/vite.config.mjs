import fs from 'node:fs';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

function injectSwPrecachePlugin() {
    return {
        name: 'inject-sw-precache',
        apply: 'build',
        writeBundle(options, bundle) {
            const outDir = options.dir || resolve(__dirname, 'dist');
            const swPath = resolve(outDir, 'sw.js');
            if (!fs.existsSync(swPath)) return;

            const assets = Object.keys(bundle)
                .filter((file) => /\.(?:js|css|svg|png|woff2?|wasm)$/i.test(file))
                .map((file) => `./${file.replace(/^\.?\//, '')}`)
                .sort();

            const swContent = fs.readFileSync(swPath, 'utf8');
            const updated = swContent.replace(
                'const PRECACHE_BUILD_ASSETS = [];',
                `const PRECACHE_BUILD_ASSETS = ${JSON.stringify(assets)};`
            );
            fs.writeFileSync(swPath, updated, 'utf8');
        },
    };
}

export default defineConfig({
    root: __dirname,
    base: '/AutoOffer/',
    plugins: [vue(), injectSwPrecachePlugin()],
    build: {
        outDir: resolve(__dirname, 'dist'),
        emptyOutDir: true,
        target: 'esnext',
    },
    server: {
        port: 5173,
    },
    test: {
        environment: 'jsdom',
        globals: true,
        exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    },
});