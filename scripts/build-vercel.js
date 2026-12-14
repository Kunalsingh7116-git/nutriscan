const { execSync } = require('node:child_process');

if (process.env.VERCEL_ENV === 'preview') {
  execSync('node --test server/*.test.js', {
    stdio: 'inherit', env: { ...process.env, NODE_ENV: 'test', VERCEL: '', NUTRISCAN_AUDIT_MONGO_PORT: '' },
  });
  execSync('npm --prefix client test -- --watchAll=false --runInBand', {
    stdio: 'inherit', env: { ...process.env, CI: 'true' },
  });
}

execSync('npm run build', { stdio: 'inherit' });

// Keep Chromium out of regular builds. Run this isolated smoke test only when requested.
if (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_MESSAGE?.includes('[check-ui]')) {
  execSync('npm install --prefix /tmp/ns-ui --no-audit --no-fund --ignore-scripts @sparticuz/chromium@133.0.0 playwright-core@1.50.1', { stdio: 'inherit' });
  execSync('node scripts/check-profile.cjs', { stdio: 'inherit', env: { ...process.env, NODE_PATH: '/tmp/ns-ui/node_modules' } });
}
