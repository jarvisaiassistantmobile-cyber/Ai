import worker from "./src/index.js";

const originalFetch = globalThis.fetch;
const originalSetTimeout = globalThis.setTimeout;
const originalClearTimeout = globalThis.clearTimeout;

let passed = 0;
let failed = 0;

async function runTest(name, mockFetch, expectedStatus, expectedCalls) {
  let calls = 0;

  globalThis.fetch = async (...args) => {
    calls++;
    return mockFetch(calls, ...args);
  };

  // Keep edge tests fast while preserving retry flow.
  globalThis.setTimeout = (callback) => {
    originalSetTimeout(callback, 0);
    return 1;
  };

  globalThis.clearTimeout = () => {};

  try {
    const request = new Request("https://example.test/chat", {
      method: "POST",
      headers: {
        Origin: "http://localhost:8081",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ message: "Hello JARVIS" })
    });

    const response = await worker.fetch(request, {
      GEMINI_API_KEY: "MOCK_TEST_KEY",
      ALLOWED_ORIGIN: "http://localhost:8081"
    });

    const data = await response.json();
    const ok =
      response.status === expectedStatus &&
      calls === expectedCalls;

    if (ok) passed++;
    else failed++;

    console.log(
      `${ok ? "PASS" : "FAIL"} | ${name} | HTTP ${response.status} | Calls ${calls} | ${JSON.stringify(data)}`
    );
  } catch (error) {
    failed++;
    console.log(`FAIL | ${name} | ${error.message}`);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
}

const success = () => new Response(
  JSON.stringify({
    candidates: [{
      content: {
        parts: [{ text: "JARVIS online." }]
      }
    }]
  }),
  { status: 200 }
);

await runTest(
  "Retry-After zero seconds",
  (call) => call === 1
    ? new Response("Busy", {
        status: 503,
        headers: { "Retry-After": "0" }
      })
    : success(),
  200,
  2
);

await runTest(
  "Retry-After seconds",
  (call) => call === 1
    ? new Response("Busy", {
        status: 503,
        headers: { "Retry-After": "0.001" }
      })
    : success(),
  200,
  2
);

await runTest(
  "Retry-After HTTP date",
  (call) => call === 1
    ? new Response("Busy", {
        status: 503,
        headers: {
          "Retry-After": new Date(Date.now()).toUTCString()
        }
      })
    : success(),
  200,
  2
);

await runTest(
  "Invalid Gemini JSON",
  () => new Response("not-json", { status: 200 }),
  502,
  1
);

await runTest(
  "Empty Gemini reply",
  () => new Response(
    JSON.stringify({ candidates: [] }),
    { status: 200 }
  ),
  502,
  1
);

console.log(`\nEDGE TEST RESULT: ${passed}/5 passed, ${failed} failed.`);
