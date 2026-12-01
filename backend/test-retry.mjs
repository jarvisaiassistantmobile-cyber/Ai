import worker from "./src/index.js";

const originalFetch = globalThis.fetch;

const successResponse = () => new Response(
  JSON.stringify({
    candidates: [{
      content: {
        parts: [{ text: "JARVIS online." }]
      }
    }]
  }),
  { status: 200 }
);

async function runTest(name, statuses, expectedStatus, expectedCalls) {
  let calls = 0;

  globalThis.fetch = async () => {
    const status = statuses[calls] ?? 200;
    calls++;

    if (status === "NETWORK") {
      throw new Error("Mock network failure");
    }

    if (status === 200) return successResponse();

    return new Response(
      JSON.stringify({
        error: { message: "Mock provider error" }
      }),
      { status }
    );
  };

  try {
    const request = new Request(
      "https://example.test/chat",
      {
        method: "POST",
        headers: {
          "Origin": "http://localhost:8081",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ message: "Hello JARVIS" })
      }
    );

    const response = await worker.fetch(request, {
      GEMINI_API_KEY: "MOCK_TEST_KEY",
      ALLOWED_ORIGIN: "http://localhost:8081"
    });

    const data = await response.json();
    const passed =
      response.status === expectedStatus &&
      calls === expectedCalls;

    console.log(
      `${passed ? "PASS" : "FAIL"} | ${name} | HTTP ${response.status} | Calls ${calls} | ${JSON.stringify(data)}`
    );

    return passed;
  } finally {
    globalThis.fetch = originalFetch;
  }
}

let passed = 0;

if (await runTest("503 -> 503 -> 200", [503, 503, 200], 200, 3)) passed++;
if (await runTest("429 -> 200", [429, 200], 200, 2)) passed++;
if (await runTest("400 no retry", [400], 502, 1)) passed++;
if (await runTest("Network failure no retry", ["NETWORK"], 502, 1)) passed++;
if (await runTest("503 after all retries", [503, 503, 503], 503, 3)) passed++;
if (await runTest("429 after all retries", [429, 429, 429], 429, 3)) passed++;

console.log(`\nRESULT: ${passed}/6 tests passed.`);
