// // Run with: k6 run -e SUPABASE_URL=your_url -e SUPABASE_ANON_KEY=your_key scripts/load_test_k6.js
// import http from 'k6/http';
// import { check, sleep } from 'k6';

// export const options = {
//   stages: [
//     { duration: '10s', target: 50 },  // Ramp up to 50 concurrent outpatient devices
//     { duration: '20s', target: 100 }, // Peak clinic concurrency (100 active patients)
//     { duration: '10s', target: 0 },   // Ramp down
//   ],
//   thresholds: {
//     // TC-NFR-01: >= 95% of queue state sync responses must complete under 2000ms (< 2 seconds)
//     http_req_duration: ['p(95)<2000'],
//     http_req_failed: ['rate<0.01'],
//   },
// };

// const SUPABASE_URL = __ENV.SUPABASE_URL;
// const SUPABASE_ANON_KEY = __ENV.SUPABASE_ANON_KEY;
// const TEST_TOKEN = '11111111-1111-4111-8111-111111111111';

// export default function () {
//   const url = `${SUPABASE_URL}/rest/v1/rpc/get_live_queue_ewt`;
//   const payload = JSON.stringify({ p_token: TEST_TOKEN });

//   const params = {
//     headers: {
//       'Content-Type': 'application/json',
//       apikey: SUPABASE_ANON_KEY,
//       Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
//     },
//   };

//   const res = http.post(url, payload, params);

//   check(res, {
//     'status is 200': (r) => r.status === 200,
//     'latency < 2000ms (TC-NFR-01)': (r) => r.timings.duration < 2000,
//   });

//   sleep(1);
// }

// Run with: node --env-file=.env.local scripts/load_test_node.mjs
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const TEST_TOKEN = '11111111-1111-4111-8111-111111111111';

async function runLoadTest(concurrentUsers = 100) {
  const url = `${SUPABASE_URL}/rest/v1/rpc/get_live_queue_ewt`;
  const headers = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
  };

  const tasks = Array.from({ length: concurrentUsers }, async () => {
    const start = performance.now();
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ p_token: TEST_TOKEN }),
    });
    const durationMs = performance.now() - start;
    return { ok: res.ok, durationMs };
  });

  const results = await Promise.all(tasks);
  const latencies = results.map((r) => r.durationMs).sort((a, b) => a - b);
  const successCount = results.filter((r) => r.ok).length;
  const avgMs = (latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(1);
  const p95Ms = latencies[Math.floor(latencies.length * 0.95)].toFixed(1);

  console.table([
    {
      Concurrent_Patients: concurrentUsers,
      Success_Rate: `${((successCount / concurrentUsers) * 100).toFixed(1)}%`,
      Avg_Latency_ms: avgMs,
      P95_Latency_ms: p95Ms,
      TC_NFR_01_Target_Under_2000ms: Number(p95Ms) < 2000 ? 'PASSED' : 'FAILED',
    },
  ]);
}

runLoadTest(100);
