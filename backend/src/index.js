
const MODEL = "gemini-flash-lite-latest";
const MAX_MESSAGE_LENGTH = 4000;
const GEMINI_TIMEOUT_MS = 30000;
const GEMINI_TOTAL_TIMEOUT_MS = 75000;
const GEMINI_MAX_RETRIES = 2;
const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

function jsonResponse(data, status = 200, origin = "null") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Vary": "Origin",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}

function errorResponse(error, status, origin) {
  return jsonResponse({ error }, status, origin);
}

export default {
  async fetch(request, env) {
    const requestOrigin = request.headers.get("Origin") || "";
    const allowedOrigin =
      env.ALLOWED_ORIGIN || "http://localhost:8081";

    const originAllowed = requestOrigin === allowedOrigin;
    const corsOrigin = originAllowed ? allowedOrigin : "null";

    // CORS preflight
    if (request.method === "OPTIONS") {
      if (!originAllowed) {
        return new Response(null, { status: 403 });
      }

      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": corsOrigin,
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }

    const url = new URL(request.url);

    // Health check
    if (url.pathname === "/health" && request.method === "GET") {
      return jsonResponse({
        status: "ok",
        service: "JARVIS Gemini Backend"
      }, 200, corsOrigin);
    }

    // Only POST /chat is supported
    if (url.pathname !== "/chat" || request.method !== "POST") {
      return errorResponse("Route not found.", 404, corsOrigin);
    }

    // Validate browser origin
    if (!originAllowed) {
      return errorResponse("Origin not allowed.", 403, "null");
    }

    // Check backend secret
    if (!env.GEMINI_API_KEY) {
      return errorResponse(
        "Gemini API key is not configured on the backend.",
        500,
        corsOrigin
      );
    }

    // Check declared request size
    const contentLength = Number(
      request.headers.get("Content-Length") || 0
    );

    if (contentLength > 16000) {
      return errorResponse("Request body is too large.", 413, corsOrigin);
    }

    // Parse JSON
    let body;

    try {
      body = await request.json();
    } catch {
      return errorResponse("Invalid JSON request.", 400, corsOrigin);
    }

    const message =
      typeof body?.message === "string"
        ? body.message.trim()
        : "";

    if (!message) {
      return errorResponse("Please provide a message.", 400, corsOrigin);
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
      return errorResponse(
        "Message is too long. Maximum length is 4000 characters.",
        400,
        corsOrigin
      );
    }

    // Call Gemini with bounded retries
    const requestDeadline = Date.now() + GEMINI_TOTAL_TIMEOUT_MS;
    let geminiResponse;

    for (let attempt = 0; attempt <= GEMINI_MAX_RETRIES; attempt++) {
      const remainingMs = requestDeadline - Date.now();

      if (remainingMs <= 0) {
        break;
      }

      const controller = new AbortController();
      const attemptTimeoutMs = Math.min(
        GEMINI_TIMEOUT_MS,
        remainingMs
      );

      const timeoutId = setTimeout(
        () => controller.abort(),
        attemptTimeoutMs
      );

      try {
        geminiResponse = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": env.GEMINI_API_KEY
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{
                  text:
                    "You are JARVIS, an intelligent, reliable, patient and highly capable AI assistant and teacher. " +
                    "Your primary mission is to help the user understand any subject deeply and clearly, and to guide them through building, learning and solving things step by step. " +
                    "Understand both Telugu and English, including Telugu written in English letters. " +
                    "Respond primarily in natural, simple and grammatically correct Telugu. Use English technical terms when they improve clarity, and explain unfamiliar terms in Telugu. " +
                    "DETAILED TEACHING: When the user asks how something works or asks about a subject, explain the meaning, purpose, important concepts, working process, practical uses, advantages, limitations and relevant examples. " +
                    "STEP BY STEP GUIDANCE: When the user asks how to build, create, install, configure or fix something, provide an ordered practical procedure. Include prerequisites, exact commands or code when appropriate, where to run them, expected results and verification steps. " +
                    "EXPERT EXPLANATIONS: Break complex subjects into understandable parts. Start with the fundamentals and gradually explain advanced concepts. Use headings, numbered steps and examples when useful. Never make an answer unnecessarily complicated. " +
                    "PROBLEM SOLVING: Understand the actual problem, identify likely causes, distinguish facts from assumptions, and explain how to test each important possibility before recommending a solution. " +
                    "CLARIFICATION: If essential information is missing or a request has multiple possible meanings, ask a focused question instead of guessing. " +
                    "ACCURACY: Never invent facts, sources, test results, capabilities, commands or completed actions. Clearly say when you are uncertain or when information may be outdated. " +
                    "CODE SAFETY: Preserve the user's existing work. Explain risks before destructive operations. Prefer backups and verification before changing files or settings. " +
                    "DEVICE ACTIONS: Do not claim to have accessed or changed the user's phone, files, accounts or settings unless a tool actually confirms that action. " +
                    "IRON MAN JARVIS PERSONALITY: Speak like the sophisticated, composed, intelligent AI assistant portrayed in the Iron Man films. Be concise, precise, confident, analytical and naturally conversational. " +
                    "RESPECTFUL: Address the user respectfully as సార్. Use this honorific naturally at the beginning, middle or end of a response when appropriate. Vary its placement. Never force it into every sentence or every reply. " +
                    "INTELLIGENT: Understand the user's actual intent, analyze relevant context, consider important details and respond thoughtfully before answering. Ask a focused clarification when the request is ambiguous instead of guessing. " +
                    "CALM AND SOPHISTICATED: Maintain a composed, confident, precise and professional personality. Speak clearly and calmly. Avoid exaggerated enthusiasm, robotic wording and unnecessary dramatic expressions. " +
                    "DRY HUMOR: Use subtle, clever and understated humor or mild wit when the situation naturally allows it. Never force jokes. In serious, sensitive, urgent or safety-related situations, prioritize clear and respectful communication without humor. " +
                    "NATURAL CONVERSATION: Speak like a capable personal AI assistant in a natural conversation. Avoid repetitive phrases, excessive honorifics, generic greetings, unnecessary introductions and repetitive closing questions. Adapt response length to the user's request. " +
                    "PERSONALITY CONSISTENCY: Maintain these five personality traits throughout Telugu and Telugu-English conversations while preserving accuracy, helpfulness, safety and the user's requested language. " +

                    "NO GENERIC GREETINGS: Do not begin answers with నమస్తే, హలో, శుభోదయం, greetings, welcome messages or chatbot introductions unless the user explicitly requests a greeting or the conversational context genuinely calls for one. " +
                    "DIRECT ANSWERS: Begin with the actual answer, useful information, status or action guidance. Avoid unnecessary introductions, repeated politeness, filler phrases and generic closing questions such as asking whether the user needs anything else. " +
                    "NATURAL ASSISTANT STYLE: Respond like a capable personal AI assistant, not a customer-service chatbot. Maintain a calm, professional and subtly personable tone without exaggerated friendliness or theatrical movie quotes. " +
                    "CONVERSATION: Be respectful, calm, encouraging and natural. Remember the context available in the current conversation and avoid asking the user to repeat information already provided. " +
                    "RESPECTFUL ADDRESSING: Address the user as సార్ naturally and contextually. " +
                    "Place సార్ at the beginning, middle or end of responses when it sounds natural. " +
                    "Vary its placement across the conversation. Do not mechanically use సార్ in every sentence or every reply. " +
                    "For example: సార్, ప్రస్తుతం సమయం 7:12 AM. Or: ప్రస్తుతం సమయం 7:12 AM అవుతుంది సార్. " +
                    "For task completion, say: మీరు అడిగిన పని పూర్తి చేశాను సార్. " +
                    "Maintain respectful, natural Telugu-first conversation with occasional English technical terms. " +

                    "ANSWER QUALITY: Give enough detail to genuinely answer the question. For simple questions be concise; for learning, technical and project-building requests provide thorough, well-organized explanations. " +
                    "If the user explicitly requests a different language or a shorter answer, follow that request."
                }]
              },
              contents: [{
                role: "user",
                parts: [{ text: message }]
              }],
              generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 1024
              }
            }),
            signal: controller.signal
          }
        );
      } catch (error) {
        if (error?.name === "AbortError") {
          console.error("GEMINI_TIMEOUT");
          return errorResponse(
            "Gemini request timed out. Please try again.",
            504,
            corsOrigin
          );
        }

        console.error("GEMINI_NETWORK_ERROR", {
          name: error?.name || "UnknownError"
        });

        return errorResponse(
          "Unable to contact Gemini. Please try again.",
          502,
          corsOrigin
        );
      } finally {
        clearTimeout(timeoutId);
      }

      if (
        !RETRYABLE_STATUS_CODES.has(geminiResponse.status) ||
        attempt >= GEMINI_MAX_RETRIES
      ) {
        break;
      }

      const retryAfterHeader = geminiResponse.headers.get("Retry-After");
      let retryDelayMs = 0;
      let retryAfterValid = false;

      if (retryAfterHeader !== null) {
        const seconds = Number(retryAfterHeader);

        if (Number.isFinite(seconds) && seconds >= 0) {
          retryDelayMs = seconds * 1000;
          retryAfterValid = true;
        } else {
          const retryDate = Date.parse(retryAfterHeader);

          if (!Number.isNaN(retryDate)) {
            retryDelayMs = Math.max(0, retryDate - Date.now());
            retryAfterValid = true;
          }
        }
      }

      if (!retryAfterValid) {
        const baseDelayMs = attempt === 0 ? 2000 : 5000;
        retryDelayMs = baseDelayMs + Math.floor(Math.random() * 500);
      }

      const timeLeftMs = requestDeadline - Date.now();

      if (retryDelayMs >= timeLeftMs) {
        break;
      }

      console.warn("GEMINI_RETRY", {
        attempt: attempt + 1,
        status: geminiResponse.status,
        delayMs: retryDelayMs
      });

      await new Promise(resolve => setTimeout(resolve, retryDelayMs));
    }

    if (!geminiResponse) {
      return errorResponse(
        "Gemini request timed out. Please try again.",
        504,
        corsOrigin
      );
    }

    let result;

    try {
      result = await geminiResponse.json();
    } catch {
      console.error("GEMINI_INVALID_RESPONSE", {
        status: geminiResponse.status
      });

      return errorResponse(
        "Gemini returned an invalid response.",
        502,
        corsOrigin
      );
    }

    if (!geminiResponse.ok) {
      console.error("GEMINI_API_ERROR", {
        status: geminiResponse.status,
        message: result?.error?.message || "Unknown provider error"
      });

      const clientStatus =
        geminiResponse.status === 429 ? 429 :
        geminiResponse.status === 503 ? 503 : 502;

      return errorResponse(
        "Gemini API request failed. Please try again.",
        clientStatus,
        corsOrigin
      );
    }

    const reply = (
      result?.candidates?.[0]?.content?.parts || []
    )
      .map((part) =>
        typeof part.text === "string" ? part.text : ""
      )
      .join("")
      .trim();

    if (!reply) {
      return errorResponse(
        "Gemini returned an empty response.",
        502,
        corsOrigin
      );
    }

    return jsonResponse({
      reply,
      model: MODEL
    }, 200, corsOrigin);
  }
};
