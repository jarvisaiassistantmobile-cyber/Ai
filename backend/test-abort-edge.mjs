import worker from "./src/index.js";

const originalFetch = globalThis.fetch;
const originalSetTimeout = globalThis.setTimeout;
const originalClearTimeout = globalThis.clearTimeout;

let calls = 0;
let abortDetected = false;
let passed = 0;
let failed = 0;

globalThis.setTimeout = (callback, delay) => {
  if (delay === 30000) {
    queueMicrotask(callback);
  }
  return 12345;
};

globalThis.clearTimeout = () => {};

globalThis.fetch = async (url, options) => {
  calls++;

  return new Promise((resolve, reject) => {
    options.signal.addEventListener("abort", () => {
      abortDetected = true;
      const error = new Error("Mock request aborted");
      error.name = "AbortError";
      reject(error);
    }, { once: true });
  });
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
    response.status === 504 &&
    calls === 1 &&
    abortDetected;

  if (ok) passed++;
  else failed++;

  console.log(
    `${ok ? "PASS" : "FAIL"} | Abort Timeout | HTTP ${response.status} | Calls ${calls} | Abort ${abortDetected}`
  );
  console.log(JSON.stringify(data));

} catch (error) {
  failed++;
  console.log(`FAIL | ${error.message}`);
} finally {
  globalThis.fetch = originalFetch;
  globalThis.setTimeout = originalSetTimeout;
  globalThis.clearTimeout = originalClearTimeout;
}

console.log(`\nABORT EDGE RESULT: ${passed}/1 passed, ${failed} failed.`);
