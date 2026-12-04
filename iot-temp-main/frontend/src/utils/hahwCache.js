const memoryCache = new Map();

function readStorage(key) {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or serialization issues
  }
}

export function getCacheEntry(key) {
  if (memoryCache.has(key)) {
    return memoryCache.get(key);
  }
  const stored = readStorage(key);
  if (stored !== null) {
    memoryCache.set(key, stored);
  }
  return stored;
}

export function setCacheEntry(key, value) {
  memoryCache.set(key, value);
  writeStorage(key, value);
}

export function getCachedDeviceRecords(deviceKey) {
  if (!deviceKey || deviceKey === "all") {
    const knt = getCacheEntry("hahw:summary:KNT");
    const amro = getCacheEntry("hahw:summary:AMRO");
    if (Array.isArray(knt) && Array.isArray(amro)) {
      return [...knt, ...amro];
    }
    return null;
  }
  return getCacheEntry(`hahw:summary:${String(deviceKey).toUpperCase()}`);
}

export function setCachedDeviceRecords(deviceKey, records) {
  if (!deviceKey) return;
  const upper = String(deviceKey).toUpperCase();
  setCacheEntry(`hahw:summary:${upper}`, records);
}

export function getCachedTrainDetail(recordId) {
  if (!recordId) return null;
  return getCacheEntry(`hahw:detail:${recordId}`);
}

export function setCachedTrainDetail(recordId, record) {
  if (!recordId || !record) return;
  // Store full train details in memory to avoid sessionStorage quota limits
  memoryCache.set(`hahw:detail:${recordId}`, record);
}
