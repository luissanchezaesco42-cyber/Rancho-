import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// En GitHub Actions: "compilación N". En tu PC: "desarrollo".
const build = process.env.GITHUB_RUN_NUMBER ? `compilación ${process.env.GITHUB_RUN_NUMBER}` : 'desarrollo';

export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(build), __VERSION__: JSON.stringify(version.split('.').slice(0, 2).join('.')) },
  test: { environment: 'jsdom' },
});
