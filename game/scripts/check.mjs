// Type-check one module against the shared core, without tripping over modules other people are still writing.
//   npm run check -- sim        checks src/core, src/sim and dev/sim*
//   npm run check               checks everything
import { writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const mod = process.argv[2];
let project = '.';
if (mod) {
  mkdirSync('.check', { recursive: true });
  project = `.check/tsconfig.${mod}.json`;
  writeFileSync(project, JSON.stringify({ extends: '../tsconfig.json', include: ['../src/core/**/*', `../src/${mod}/**/*`, `../dev/${mod}*.ts`, '../src/vite-env.d.ts'] }, null, 2));
}
const r = spawnSync('npx', ['tsc', '--noEmit', '-p', project], { stdio: 'inherit' });
process.exit(r.status ?? 1);
