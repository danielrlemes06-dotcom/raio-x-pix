import { defineConfig } from 'vitest/config';

export default defineConfig({
  // O site é publicado como projeto em https://<usuario>.github.io/raio-x-pix/
  base: '/raio-x-pix/',
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
