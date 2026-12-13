const { execSync } = require('node:child_process');

if (process.env.VERCEL_ENV === 'preview') {
  execSync('node --check server/security.test.js && node --test server/recovery.test.js server/profileStats.test.js server/tabFlows.test.js', { stdio: 'inherit' });
}

execSync('npm run build', {
  stdio: 'inherit',
  env: { ...process.env, REACT_APP_MAX_MEAL_PHOTO_MB: '4', GENERATE_SOURCEMAP: 'false' },
});

// Keep Chromium out of regular builds. Run this isolated smoke test only when requested.
if (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_MESSAGE?.includes('[check-ui]')) {
  execSync('npm install --prefix /tmp/ns-ui --no-audit --no-fund --ignore-scripts @sparticuz/chromium@133.0.0 playwright-core@1.50.1', { stdio: 'inherit' });
  execSync('node scripts/check-profile.cjs', { stdio: 'inherit', env: { ...process.env, NODE_PATH: '/tmp/ns-ui/node_modules' } });
  execSync('npm --prefix client test -- --watchAll=false --runInBand Alerts.test.js energyEstimate.test.js libraryFoods.test.js Layout.test.js useReducedMotion.test.js', {
    stdio: 'inherit', env: { ...process.env, CI: 'true' },
  });
}
