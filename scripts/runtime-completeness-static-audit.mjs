import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceExt = new Set(['.ts', '.tsx', '.js', '.mjs']);
const ignoredDirs = new Set(['node_modules', '.git', '.next']);

function walk(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoredDirs.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const files = walk(root).filter((p) => sourceExt.has(path.extname(p)) && !p.endsWith('.yedek'));
const source = files.map((p) => fs.readFileSync(p, 'utf8')).join('\n');
const rpcNames = [...source.matchAll(/\.rpc\(\s*["']([^"']+)["']/g)].map((m) => m[1]);
const relationNames = [...source.matchAll(/\.from\(\s*["']([^"']+)["']/g)].map((m) => m[1]);
const rpcs = [...new Set(rpcNames)].sort();
const relations = [...new Set(relationNames)].sort();

const migrationDir = path.join(root, 'supabase', 'migrations');
const migrationSql = fs.readdirSync(migrationDir)
  .filter((n) => n.endsWith('.sql'))
  .sort()
  .map((n) => fs.readFileSync(path.join(migrationDir, n), 'utf8'))
  .join('\n');

const missingRpc = rpcs.filter((name) => {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return !new RegExp(`(?:CREATE\\s+(?:OR\\s+REPLACE\\s+)?FUNCTION\\s+public\\.${escaped}\\b|to_regprocedure\\s*\\(\\s*['\"]public\\.${escaped}\\()`, 'i').test(migrationSql);
});

const missingRelation = relations.filter((name) => {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return !new RegExp(`CREATE\\s+(?:TABLE|VIEW)\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?public\\.${escaped}\\b`, 'i').test(migrationSql);
});

const forbiddenLiveRpc = ['spend_credits', 'get_study_history'].filter((name) => rpcs.includes(name));

console.log(`Runtime RPC references: ${rpcs.length}`);
console.log(`Runtime relation references: ${relations.length}`);

if (missingRpc.length) {
  console.error('RPCs referenced by live source but not represented in migrations:', missingRpc.join(', '));
}
if (missingRelation.length) {
  console.error('Relations referenced by live source but not represented in migrations:', missingRelation.join(', '));
}
if (forbiddenLiveRpc.length) {
  console.error('Known nonexistent production RPC is still referenced:', forbiddenLiveRpc.join(', '));
}

if (missingRpc.length || missingRelation.length || forbiddenLiveRpc.length) process.exit(1);
console.log('RUNTIME COMPLETENESS STATIC AUDIT: PASS');
