export type RoomLanguage = "zh" | "en";
export const languageCookie = "av-room-language";
export function readRoomLanguage(): RoomLanguage {
  return document.cookie
    .split(";")
    .some((entry) => entry.trim() === languageCookie + "=en")
    ? "en"
    : "zh";
}
export function saveRoomLanguage(language: RoomLanguage) {
  document.cookie =
    languageCookie +
    "=" +
    language +
    "; Path=/experiments; Max-Age=31536000; SameSite=Lax";
}
