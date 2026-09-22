import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const migrationPath = path.join(
  root,
  'supabase/migrations/20260918060131_duel_ready_state_hardening_p1.sql'
);
const clientPath = path.join(root, 'app/duello/[id]/page.tsx');
const runtimeVerifyPath = path.join(root, 'supabase/tests/runtime_completeness_verify.sql');

const migration = fs.readFileSync(migrationPath, 'utf8');
const client = fs.readFileSync(clientPath, 'utf8');
const runtimeVerify = fs.readFileSync(runtimeVerifyPath, 'utf8');

const checks = [
  ['migration replaces activate_matched_duel', /CREATE OR REPLACE FUNCTION public\.activate_matched_duel\(p_duel_id uuid\)/i.test(migration)],
  ['activation serializes with row lock', /WHERE id = p_duel_id\s+FOR UPDATE;/i.test(migration)],
  ['player one readiness is fresh', /player_one_last_seen_at >= v_ready_cutoff/i.test(migration)],
  ['player two readiness is fresh', /player_two_last_seen_at >= v_ready_cutoff/i.test(migration)],
  ['human branch requires both players', /d\.opponent_type = 'human'[\s\S]*d\.player_one_id IS NOT NULL[\s\S]*d\.player_two_id IS NOT NULL/i.test(migration)],
  ['system branch requires human readiness', /d\.opponent_type = 'system'[\s\S]*d\.player_one_last_seen_at >= v_ready_cutoff/i.test(migration)],
  ['matched transition clears player one readiness', /NEW\.player_one_last_seen_at := NULL/i.test(migration)],
  ['matched transition clears player two readiness', /NEW\.player_two_last_seen_at := NULL/i.test(migration)],
  ['matched transition clears started_at', /NEW\.started_at := NULL/i.test(migration)],
  ['active trigger no longer fabricates player one presence', !/IF NEW\.player_one_last_seen_at IS NULL THEN/i.test(migration)],
  ['active trigger no longer fabricates player two presence', !/IF NEW\.player_two_id IS NOT NULL AND NEW\.player_two_last_seen_at IS NULL THEN/i.test(migration)],
  ['active re-entry is idempotent by status guard', /IF v_duel\.status = 'matched' THEN/i.test(migration)],
  ['client polls activate while matched', /matchedReadyPollRef\.current = setInterval\([\s\S]*signalReady\(\)[\s\S]*1000/i.test(client)],
  ['client calls activate_matched_duel', /"activate_matched_duel"/i.test(client)],
  ['runtime verifier locks P1 readiness invariant', /Duel Ready-State Hardening P1/i.test(runtimeVerify)],
  ['runtime verifier locks legacy rewarded cutover', /Legacy rewarded-ad RPC cutover ACL mismatch/i.test(runtimeVerify)],
];

let failed = 0;
for (const [name, ok] of checks) {
  if (ok) {
    console.log(`PASS: ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL: ${name}`);
  }
}

if (failed > 0) {
  console.error(`\nDUEL READY-STATE HARDENING VERIFY: FAIL (${failed}/${checks.length} failed)`);
  process.exit(1);
}

console.log(`\nDUEL READY-STATE HARDENING VERIFY: PASS (${checks.length} checks)`);
