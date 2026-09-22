/**
 * Phase 1 external concurrency harness.
 *
 * Prerequisite fixture (staging/local only): two in_progress formal sessions for
 * the SAME authenticated user with overlapping wrong questions Q1/Q2 arranged
 * in reverse physical order. complete_test_session must sort by question_id,
 * so concurrent completion must finish without a deadlock and without duplicate
 * notebook charging/mutation.
 *
 * Required env:
 *   SUPABASE_URL
 *   SUPABASE_ANON_KEY
 *   TEST_ACCESS_TOKEN
 *   CONCURRENCY_SESSION_A
 *   CONCURRENCY_SESSION_B
 */

const required = [
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "TEST_ACCESS_TOKEN",
  "CONCURRENCY_SESSION_A",
  "CONCURRENCY_SESSION_B",
];

for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing required env: ${key}`);
    process.exit(2);
  }
}

const url = process.env.SUPABASE_URL.replace(/\/$/, "");
const headers = {
  apikey: process.env.SUPABASE_ANON_KEY,
  Authorization: `Bearer ${process.env.TEST_ACCESS_TOKEN}`,
  "Content-Type": "application/json",
};

async function complete(sessionId, signal) {
  const response = await fetch(`${url}/rest/v1/rpc/complete_test_session`, {
    method: "POST",
    headers,
    body: JSON.stringify({ p_session_id: sessionId }),
    signal,
  });

  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }

  return { status: response.status, ok: response.ok, body };
}

const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 15000);

try {
  const [a, b] = await Promise.all([
    complete(process.env.CONCURRENCY_SESSION_A, controller.signal),
    complete(process.env.CONCURRENCY_SESSION_B, controller.signal),
  ]);

  console.log(JSON.stringify({ sessionA: a, sessionB: b }, null, 2));

  if (!a.ok || !b.ok) {
    console.error("CONCUR-06 FAIL: at least one concurrent completion failed.");
    process.exit(1);
  }

  console.log("CONCUR-06 PASS: both overlapping sessions completed without deadlock.");
} catch (error) {
  console.error("CONCUR-06 FAIL:", error);
  process.exit(1);
} finally {
  clearTimeout(timeout);
}
