import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const implementationRoots = ['src', 'scripts', 'electron'];
const requiredFiles = [
  'package.json',
  'capacitor.config.ts',
  'electron/main.cjs',
  'electron/preload.cjs',
  'scripts/worker.ts',
  'scripts/run-next.mjs',
  'src/app/api/health/route.ts',
];
const forbiddenImplementationPatterns = [
  /JIVRUS-AI-SYSTEM/i,
  /OpenClaw/i,
  /Hermes Agent/i,
  /next-auth/i,
  /passport/i,
  /jsonwebtoken/i,
  /Authorization\s*:/i,
  /Bearer\s+/i,
  /document\.cookie/i,
  /localStorage\.(getItem|setItem)\(['"](?:token|session|auth)/i,
  /bcrypt/i,
  /supabase/i,
  /oauth/i,
  /login/i,
];
const sourceExtensions = new Set(['.ts', '.tsx', '.mjs', '.cjs', '.js', '.json', '.swift', '.java', '.gradle', '.xml']);

function collectFiles(directory) {
  const absolute = path.join(root, directory);
  if (!fs.existsSync(absolute)) return [];
  const files = [];
  const entries = fs.readdirSync(absolute, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === 'build' || entry.name === 'Pods') continue;
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...collectFiles(relative));
    else if (sourceExtensions.has(path.extname(entry.name))) files.push(relative);
  }
  return files;
}

const missing = requiredFiles.filter((file) => !fs.existsSync(path.join(root, file)));
const sourceFiles = implementationRoots.flatMap(collectFiles)
  .filter((relative) => relative !== 'scripts/verify-project.mjs');
const findings = [];
for (const relative of sourceFiles) {
  const text = fs.readFileSync(path.join(root, relative), 'utf8');
  for (const pattern of forbiddenImplementationPatterns) {
    if (pattern.test(text)) findings.push(`${relative}: ${pattern}`);
  }
}

const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const checks = [
  ['required files', missing.length === 0, missing.length ? `missing ${missing.join(', ')}` : 'all present'],
  ['open API source', !findings.length, findings.length ? findings.join('; ') : 'no auth/dependency patterns in implementation roots'],
  ['product identity', packageJson.build?.appId === 'com.joshclaw.damflood' && packageJson.build?.productName === 'Dam Flood Prevention System', `appId=${packageJson.build?.appId ?? 'missing'}`],
  ['four-second default', fs.readFileSync(path.join(root, 'scripts/worker.ts'), 'utf8').includes('POLL_INTERVAL_MS') && fs.readFileSync(path.join(root, 'src/lib/damwatch/collector.ts'), 'utf8').includes('4000'), 'worker and collector expose the polling contract'],
  ['native shell separation', !fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8').match(/\/api\/(?:status|dam\/open|dam\/close|dam\/auto)/), 'electron only loads the server URL'],
];

for (const [label, passed, detail] of checks) {
  process.stdout.write(`${passed ? 'PASS' : 'FAIL'} ${label}: ${detail}\n`);
}
if (checks.some(([, passed]) => !passed)) process.exit(1);
