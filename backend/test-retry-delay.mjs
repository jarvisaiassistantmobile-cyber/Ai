import worker from "./src/index.js";

const originalFetch = globalThis.fetch;
const originalSetTimeout = globalThis.setTimeout;
const originalClearTimeout = globalThis.clearTimeout;
const originalWarn = console.warn;

let passed = 0;
let failed = 0;

async function runTest(name, firstResponse, expectedDelay) {
  let calls = 0;
  let loggedDelay = null;

  globalThis.fetch = async () => {
    calls++;
    return calls === 1 ? firstResponse() : new Response(
      JSON.stringify({
        candidates: [{
          content: { parts: [{ text: "JARVIS online." }] }
        }]
      }),
      { status: 200 }
    );
  };

  console.warn = (event, details) => {
    if (event === "GEMINI_RETRY") {
      loggedDelay = details.delayMs;
    }
  };

  globalThis.setTimeout = (callback) =>
    originalSetTimeout(callback, 0);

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

    const delayPassed = expectedDelay(loggedDelay);
    const ok =
      response.status === 200 &&
      calls === 2 &&
      delayPassed;

    if (ok) passed++;
    else failed++;

    console.log(
      `${ok ? "PASS" : "FAIL"} | ${name} | HTTP ${response.status} | Calls ${calls} | Delay ${loggedDelay}ms`
    );
  } catch (error) {
    failed++;
    console.log(`FAIL | ${name} | ${error.message}`);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
    console.warn = originalWarn;
  }
}

await runTest(
  "Retry-After zero",
  () => new Response("Busy", {
    status: 503,
    headers: { "Retry-After": "0" }
  }),
  delay => delay === 0
);

await runTest(
  "Retry-After seconds",
  () => new Response("Busy", {
    status: 503,
    headers: { "Retry-After": "0.001" }
  }),
  delay => delay === 1
);

await runTest(
  "Retry-After future HTTP date",
  () => new Response("Busy", {
    status: 503,
    headers: {
      "Retry-After": new Date(Date.now() + 5000).toUTCString()
    }
  }),
  delay => delay >= 3000 && delay <= 5000
);

console.log(
  `\nDELAY TEST RESULT: ${passed}/3 passed, ${failed} failed.`
);
