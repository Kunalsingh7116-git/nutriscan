const { execSync } = require('node:child_process');

if (process.env.VERCEL_ENV === 'preview') {
  execSync('node --check server/security.test.js && node --test server/recovery.test.js server/profileStats.test.js', { stdio: 'inherit' });
}

execSync('npm run build', {
  stdio: 'inherit',
  env: { ...process.env, REACT_APP_MAX_MEAL_PHOTO_MB: '4', GENERATE_SOURCEMAP: 'false' },
});
