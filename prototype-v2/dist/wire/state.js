export function getLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem("av-wire:" + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function saveLocal(key, value) {
  try {
    localStorage.setItem("av-wire:" + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
