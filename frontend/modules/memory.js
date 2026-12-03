/* JARVIS Persistent Memory — Local Device Storage */

(() => {
  "use strict";

  const STORAGE_KEY = "jarvis_persistent_memory_v1";

  function getMemory() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return data && typeof data === "object" && !Array.isArray(data)
        ? data
        : {};
    } catch {
      return {};
    }
  }

  function saveMemory(memory) {
    if (!memory || typeof memory !== "object" || Array.isArray(memory)) {
      throw new TypeError("Memory must be an object.");
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
    return memory;
  }

  function remember(key, value) {
    if (typeof key !== "string" || !key.trim()) {
      throw new TypeError("Memory key must be a non-empty string.");
    }

    const memory = getMemory();
    memory[key.trim()] = {
      value,
      updatedAt: new Date().toISOString()
    };

    saveMemory(memory);
    return memory[key.trim()];
  }

  function recall(key) {
    const memory = getMemory();
    return memory[key] ?? null;
  }

  function forget(key) {
    const memory = getMemory();
    delete memory[key];
    saveMemory(memory);
  }

  function clearMemory() {
    localStorage.removeItem(STORAGE_KEY);
  }

  window.JARVISMemory = {
    getMemory,
    saveMemory,
    remember,
    recall,
    forget,
    clearMemory
  };
})();
