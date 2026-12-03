/* JARVIS Conversation History — Local Device Storage */

(() => {
  "use strict";

  const STORAGE_KEY = "jarvis_conversation_history_v1";
  const MAX_MESSAGES = 200;

  function getHistory() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  function saveHistory(history) {
    if (!Array.isArray(history)) {
      throw new TypeError("History must be an array.");
    }

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(history.slice(-MAX_MESSAGES))
    );
  }

  function addMessage(role, content) {
    if (typeof role !== "string" || typeof content !== "string") {
      throw new TypeError("Role and content must be strings.");
    }

    const history = getHistory();

    history.push({
      role,
      content,
      timestamp: new Date().toISOString()
    });

    saveHistory(history);
    return history;
  }

  function clearHistory() {
    localStorage.removeItem(STORAGE_KEY);
  }

  function getRecentHistory(count = 10) {
    const safeCount = Math.max(0, Math.min(50, Number(count) || 0));
    return getHistory().slice(-safeCount);
  }

  window.JARVISConversation = {
    getHistory,
    saveHistory,
    addMessage,
    clearHistory,
    getRecentHistory
  };
})();
