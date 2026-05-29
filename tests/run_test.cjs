// Simple CommonJS runner for combat-v2 test
const { execSync } = require('child_process');
try {
  const result = execSync('node tests/combat-v2.test.js', { 
    cwd: 'C:\\Users\\22514\\WorkBuddy\\2026-05-21-08-07-03',
    encoding: 'utf-8',
    timeout: 60000,
    stdio: 'pipe'
  });
  console.log(result.stdout || '(no stdout)');
  console.log(result.stderr || '(no stderr)');
} catch (e) {
  console.log('STDOUT:', e.stdout || '(none)');
  console.log('STDERR:', e.stderr || '(none)');
  console.log('Exit:', e.status);
}
