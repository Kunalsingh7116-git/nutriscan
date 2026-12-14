import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

export default defineConfig({
  plugins: [pluginReact()],
  source: { entry: { index: './src/index.js' } },
  html: { template: './index.html' },
  output: { distPath: { root: 'build' }, sourceMap: false },
  server: { host: '127.0.0.1', port: 3000, proxy: { '/api': 'http://localhost:5000' } },
});
