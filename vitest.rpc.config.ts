import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'

// Read-only RPC diagnostics: no real signing keys and no extrinsic submission.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['src/chain/papi.rpc.test.ts'],
    testTimeout: 45_000,
  },
})
