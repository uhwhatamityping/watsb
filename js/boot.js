/* Boot flags and creator tuning, read from the URL once. */
window.WHIMCADE_FLAGS = Object.freeze(Object.fromEntries((new URLSearchParams(location.search).get("flags") || "pause,difficulty,fullscreen").split(",").filter(Boolean).map((k) => [k, true])));
window.WHIMCADE_TUNING = Object.freeze((() => { try { const v = JSON.parse(new URLSearchParams(location.search).get("tune") || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } })());
