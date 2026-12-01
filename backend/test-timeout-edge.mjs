import worker from "./src/index.js";

const originalFetch = globalThis.fetch;
const originalNow = Date.now;

let calls = 0;
let nowCalls = 0;
let passed = 0;
let failed = 0;

async function runTest(name, clockValues, expectedStatus, expectedCalls) {
  calls = 0;
  nowCalls = 0;

  Date.now = () => {
    const value = clockValues[Math.min(nowCalls, clockValues.length - 1)];
    nowCalls++;
    return value;
  };

  globalThis.fetch = async () => {
    calls++;
    return new Response(
      JSON.stringify({ error: { message: "Mock overload" } }),
      { status: 503 }
    );
  };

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
    Date.now = originalNow;
    globalThis.fetch = originalFetch;
  }
}

await runTest(
  "Deadline expired before first attempt",
  [1000, 77000],
  504,
  0
);

console.log(`\nTIMEOUT EDGE RESULT: ${passed}/1 passed, ${failed} failed.`);
