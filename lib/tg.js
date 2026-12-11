import { createHash } from "node:crypto";
const T = process.env.TELEGRAM_BOT_TOKEN;
export const tgOn = !!T;
// Webhook secret derived from the token, so no extra env var; Telegram echoes it in a header.
export const tgSecret = () => (T ? createHash("sha256").update("sr-webhook|" + T).digest("hex").slice(0, 40) : "");
export async function tg(method, body) {
  if (!T) return null;
  const r = await fetch(`https://api.telegram.org/bot${T}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return r.json().catch(() => null);
}
export const say = (chat_id, text, buttons) => tg("sendMessage", { chat_id, text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}) });
