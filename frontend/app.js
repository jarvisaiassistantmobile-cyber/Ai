const clock = document.getElementById("clock");
const commandInput = document.getElementById("command-input");
const sendButton = document.getElementById("send-button");
const chatLog = document.getElementById("chat-log");
const voiceButton = document.getElementById("voice-button");
const voiceLabel = document.getElementById("voice-label");
const heroState = document.getElementById("hero-state");
const heroMessage = document.getElementById("hero-message");

function updateClock() {
  clock.textContent = new Date().toLocaleTimeString("en-IN", {
    hour12: false
  });
}

updateClock();
setInterval(updateClock, 1000);

const networkState = document.getElementById("network-state");

function updateNetwork() {
  networkState.textContent = navigator.onLine
    ? "CONNECTED"
    : "OFFLINE";
}

updateNetwork();
window.addEventListener("online", updateNetwork);
window.addEventListener("offline", updateNetwork);

function addMessage(author, message, type, persist = true) {
  const wrapper = document.createElement("div");
  wrapper.className = `message ${type}`;

  const label = document.createElement("span");
  label.className = "message-author";
  label.textContent = author;

  const paragraph = document.createElement("p");
  paragraph.textContent = message;

  wrapper.append(label, paragraph);
  chatLog.appendChild(wrapper);
  chatLog.scrollTop = chatLog.scrollHeight;

  if (persist && window.JARVISConversation) {
    try {
      window.JARVISConversation.addMessage(author, message);
    } catch (error) {
      console.warn("JARVIS history save failed:", error);
    }
  }
}

function restoreConversationHistory() {
  if (!window.JARVISConversation) return;

  try {
    const history = window.JARVISConversation.getHistory();

    history.forEach((entry) => {
      if (!entry || typeof entry.content !== "string") return;

      const author = entry.role === "YOU" ? "YOU" : "JARVIS";
      const type = author === "YOU" ? "user-message" : "jarvis-message";

      addMessage(author, entry.content, type, false);
    });
  } catch (error) {
    console.warn("JARVIS history restore failed:", error);
  }
}

restoreConversationHistory();


// =====================================
// JARVIS TEXT TO SPEECH
// =====================================

// Clean formatting artifacts for speech only. Keep chat display unchanged.
function cleanSpeechText(message) {
  return String(message)
    .replace(/\\\*/g, "")
    .replace(/\\_/g, "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/[>#*_~]/g, " ")
    .replace(/\b(?:as it is\s*[,;:]?\s*){2,}/gi, "as it is ")
    .replace(/\s+/g, " ")
    .trim();
}

function speakText(message) {
  if (!("speechSynthesis" in window)) {
    console.warn("Speech Synthesis is not supported.");
    return;
  }

  isJarvisSpeaking = true;
  if (recognition && isListening) recognition.stop();
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(cleanSpeechText(message));
  utterance.lang = "te-IN";
  utterance.rate = 0.95;
  utterance.pitch = 1.0;
  utterance.volume = 1.0;

  utterance.onend = () => {
    isJarvisSpeaking = false;
    if (wakeWordMode) window.setTimeout(startWakeListening, 700);
  };

  utterance.onerror = () => {
    isJarvisSpeaking = false;
    if (wakeWordMode) window.setTimeout(startWakeListening, 700);
  };

  window.speechSynthesis.speak(utterance);
}


const backendStatus = document.getElementById("backend-status");

function setBackendStatus(state, label) {
  if (!backendStatus) return;
  backendStatus.className = state;
  backendStatus.textContent = label;
}

async function checkBackendHealth() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(
      "https://jarvis-gemini-backend.comeing127.workers.dev/health",
      {
        method: "GET",
        cache: "no-store",
        signal: controller.signal
      }
    );

    if (!response.ok) {
      throw new Error(`Health check HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.status !== "ok") {
      throw new Error("Unexpected health response");
    }

    setBackendStatus("connected", "CONNECTED");
  } catch (error) {
    console.error("JARVIS backend health check failed:", error);
    setBackendStatus("disconnected", "NOT CONNECTED");
  } finally {
    clearTimeout(timeoutId);
  }
}

checkBackendHealth();

async function handleCommand() {
  const command = commandInput.value.trim();

  if (!command) return;

  isProcessingCommand = true;
  if (recognition && isListening) recognition.stop();

  addMessage("YOU", command, "user-message");
  commandInput.value = "";

  sendButton.disabled = true;
  heroState.textContent = "THINKING";
  heroMessage.textContent = "JARVIS is contacting Gemini AI...";

  try {
    const response = await fetch("https://jarvis-gemini-backend.comeing127.workers.dev/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: command
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Gemini backend request failed.");
    }

    const reply = data.reply;

    addMessage("JARVIS", reply, "jarvis-message");
    speakText(reply);
    setBackendStatus("connected", "CONNECTED");

    heroState.textContent = "GEMINI CONNECTED";
    heroMessage.textContent = "JARVIS is ready for your next command.";

  } catch (error) {
    const message = `Backend error: ${error.message}`;

    addMessage("JARVIS", message, "jarvis-message");

    setBackendStatus("error", "ERROR");
    heroState.textContent = "BACKEND ERROR";
    heroMessage.textContent = "Check the Gemini backend connection.";

  } finally {
    sendButton.disabled = false;
    isProcessingCommand = false;

    if (wakeWordMode && !isJarvisSpeaking) {
      window.setTimeout(startWakeListening, 700);
    }
  }
}

sendButton.addEventListener("click", handleCommand);

commandInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    handleCommand();
  }
});

// =====================================
// JARVIS WAKE WORD VOICE RECOGNITION
// =====================================

const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

let recognition = null;
let isListening = false;
let wakeWordMode = false;
let isJarvisSpeaking = false;
let isProcessingCommand = false;
let awaitingCommand = false;

function setVoiceStatus(label, state, message) {
  voiceLabel.textContent = label;
  heroState.textContent = state;
  heroMessage.textContent = message;
}

function normalizeVoiceText(value) {
  return value
    .toLocaleLowerCase("te-IN")
    .replace(/[.,!?;:।]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getWakeWordResponse(transcript) {
  const text = normalizeVoiceText(transcript);

  // "జార్విస్ ఉన్నావా?" / "Jarvis are you there?"
  if (
    text.includes("జార్విస్ ఉన్నావా") ||
    text.includes("జార్విస్ ఉన్నావా సార్") ||
    text.includes("jarvis are you there") ||
    text.includes("are you there jarvis")
  ) {
    return {
      type: "presence",
      reply: "చెప్పండి సార్, ఈరోజు మన ప్రాజెక్ట్ ఏంటి?"
    };
  }

  // "హే జార్విస్" / "Hey Jarvis"
  if (
    text === "హే జార్విస్" ||
    text === "హే జార్విస్ సార్" ||
    text === "hey jarvis" ||
    text === "jarvis" ||
    text === "జార్విస్"
  ) {
    return {
      type: "wake",
      reply: "ఈరోజు ప్లాన్ ఏంటి సార్?"
    };
  }

  return null;
}

function startWakeListening() {
  if (
    !recognition ||
    !wakeWordMode ||
    isJarvisSpeaking ||
    isProcessingCommand ||
    isListening
  ) {
    return;
  }

  if (!navigator.onLine) {
    setVoiceStatus(
      "NETWORK OFFLINE",
      "VOICE UNAVAILABLE",
      "ఇంటర్నెట్ కనెక్షన్ వచ్చిన తర్వాత మళ్లీ ప్రయత్నించండి."
    );
    return;
  }

  try {
    recognition.start();
  } catch (error) {
    // Recognition may already be starting.
    console.warn("Wake listening start:", error.message);
  }
}

function speakWakeReply(message) {
  addMessage("JARVIS", message, "jarvis-message");

  if (!("speechSynthesis" in window)) {
    setVoiceStatus("WAKE WORD DETECTED", "JARVIS READY", message);
    return;
  }

  if (recognition && isListening) recognition.stop();
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(cleanSpeechText(message));
  utterance.lang = "te-IN";
  utterance.rate = 0.95;
  utterance.pitch = 1.0;
  utterance.volume = 1.0;

  isJarvisSpeaking = true;

  utterance.onend = () => {
    isJarvisSpeaking = false;

    if (wakeWordMode) {
      setVoiceStatus(
        "WAKE WORD ACTIVE",
        "SYSTEM STANDBY",
        "చెప్పండి సార్. JARVIS మీ మాట వింటోంది."
      );
      startWakeListening();
    }
  };

  utterance.onerror = () => {
    isJarvisSpeaking = false;
    if (wakeWordMode) startWakeListening();
  };

  setVoiceStatus(
    "JARVIS SPEAKING",
    "WAKE WORD DETECTED",
    "మీ స్పందనకు సిద్ధంగా ఉన్నాను సార్."
  );

  window.speechSynthesis.speak(utterance);
}

if (SpeechRecognition) {
  recognition = new SpeechRecognition();

  recognition.lang = "te-IN";
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.maxAlternatives = 3;

  recognition.onstart = () => {
    isListening = true;
    voiceButton.classList.add("listening");

    setVoiceStatus(
      "WAKE WORD LISTENING",
      "JARVIS ACTIVE",
      "“హే జార్విస్” లేదా “జార్విస్ ఉన్నావా?” అని పిలవండి."
    );
  };

  recognition.onresult = (event) => {
    const result = event.results[event.results.length - 1];
    if (!result || !result.isFinal || isJarvisSpeaking) return;

    const transcript = result[0].transcript.trim();
    if (!transcript) return;

    const wakeResponse = getWakeWordResponse(transcript);

    if (wakeResponse) {
      awaitingCommand = true;
      speakWakeReply(wakeResponse.reply);
      return;
    }

    // Wake Word సమాధానం తర్వాత వచ్చే మొదటి మాట కమాండ్.
    if (wakeWordMode && awaitingCommand) {
      awaitingCommand = false;
      commandInput.value = transcript;
      recognition.stop();
      handleCommand();
      return;
    }

    // Wake word లేకుండా వచ్చిన మాటలను Gemini కి పంపకూడదు.
    const normalized = normalizeVoiceText(transcript);
    const hasWakePrefix =
      normalized.startsWith("హే జార్విస్ ") ||
      normalized.startsWith("hey jarvis ") ||
      normalized.startsWith("జార్విస్ ");

    if (wakeWordMode && !hasWakePrefix) {
      return;
    }

    let command = transcript;

    if (hasWakePrefix) {
      command = transcript
        .replace(/^(హే\s+జార్విస్|hey\s+jarvis|జార్విస్)\s*/i, "")
        .trim();
    }

    if (command) {
      commandInput.value = command;
      recognition.stop();
      handleCommand();
    }
  };

  recognition.onerror = (event) => {
    const errors = {
      "not-allowed": "మైక్రోఫోన్ అనుమతి ఇవ్వండి.",
      "service-not-allowed": "Speech Recognition అనుమతి లేదు.",
      "no-speech": "మాట వినిపించలేదు. మళ్లీ పిలవండి.",
      "network": "నెట్‌వర్క్ సమస్య. ఇంటర్నెట్ తనిఖీ చేయండి.",
      "audio-capture": "మైక్రోఫోన్ అందుబాటులో లేదు.",
      "aborted": "Voice Recognition ఆపబడింది."
    };

    const message =
      errors[event.error] || `Voice Recognition Error: ${event.error}`;

    console.warn(message);

    if (event.error === "not-allowed" ||
        event.error === "service-not-allowed") {
      wakeWordMode = false;
      setVoiceStatus("MICROPHONE PERMISSION", "VOICE UNAVAILABLE", message);
      addMessage("JARVIS", message, "jarvis-message");
    }
  };

  recognition.onend = () => {
    isListening = false;
    voiceButton.classList.remove("listening");

    if (wakeWordMode && !isJarvisSpeaking) {
      setVoiceStatus(
        "WAKE WORD RESTARTING",
        "JARVIS ACTIVE",
        "Wake Word వినికిడిని తిరిగి ప్రారంభిస్తోంది."
      );
      window.setTimeout(startWakeListening, 700);
    } else if (!wakeWordMode) {
      voiceLabel.textContent = "START WAKE WORD";
      setVoiceStatus(
        "SYSTEM STANDBY",
        "JARVIS STANDBY",
        "Wake Word మోడ్ ప్రారంభించడానికి Voice బటన్ నొక్కండి."
      );
    }
  };

  voiceButton.addEventListener("click", () => {
    if (wakeWordMode) {
      wakeWordMode = false;
      awaitingCommand = false;
      if (recognition && isListening) recognition.stop();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      isJarvisSpeaking = false;

      setVoiceStatus(
        "START WAKE WORD",
        "SYSTEM STANDBY",
        "JARVIS Wake Word మోడ్ నిలిపివేయబడింది."
      );
      voiceLabel.textContent = "START WAKE WORD";
      return;
    }

    if (!navigator.onLine) {
      setVoiceStatus(
        "NETWORK OFFLINE",
        "VOICE UNAVAILABLE",
        "ఇంటర్నెట్ కనెక్షన్ వచ్చిన తర్వాత ప్రయత్నించండి."
      );
      return;
    }

    wakeWordMode = true;
    voiceLabel.textContent = "STOP WAKE WORD";

    setVoiceStatus(
      "STARTING WAKE WORD",
      "JARVIS ACTIVATING",
      "“హే జార్విస్” లేదా “జార్విస్ ఉన్నావా?” అని పిలవండి."
    );

    startWakeListening();
  });

} else {
  voiceLabel.textContent = "VOICE RECOGNITION UNSUPPORTED";

  voiceButton.addEventListener("click", () => {
    const message =
      "ఈ బ్రౌజర్‌లో Speech Recognition అందుబాటులో లేదు. Updated Chrome ఉపయోగించండి.";

    addMessage("JARVIS", message, "jarvis-message");

    setVoiceStatus(
      "NOT SUPPORTED",
      "VOICE UNAVAILABLE",
      message
    );
  });
}

// =====================================
// LOCAL STORAGE
// =====================================

try {
  localStorage.setItem("jarvis_pwa_ui", "available");

  document.getElementById("storage-state").textContent =
    "AVAILABLE";
} catch {
  document.getElementById("storage-state").textContent =
    "UNAVAILABLE";
}

// =====================================
// SERVICE WORKER
// =====================================

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("service-worker.js")
      .catch((error) => {
        console.error(
          "Service worker registration failed:",
          error
        );
      });
  });
}
