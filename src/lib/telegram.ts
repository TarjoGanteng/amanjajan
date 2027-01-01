interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

export interface TelegramBotInfo {
  id: number;
  is_bot: boolean;
  first_name: string;
  username: string;
}

export interface TelegramWebhookInfo {
  url: string;
  pending_update_count: number;
  allowed_updates?: string[];
}

export interface TelegramInlineKeyboardButton {
  text: string;
  callback_data: string;
}

export interface TelegramInlineKeyboardMarkup {
  inline_keyboard: TelegramInlineKeyboardButton[][];
}

function getBotToken(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN belum diatur di server.");
  }
  return token;
}

export function isTelegramConfigured(): boolean {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
  return Boolean(token) && !token.includes("your-");
}

async function callTelegram<T>(
  method: string,
  payload?: Record<string, unknown>
): Promise<T> {
  const token = getBotToken();
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
  });

  const data = (await res.json().catch(() => null)) as TelegramApiResponse<T> | null;
  if (!res.ok || !data?.ok || data.result === undefined) {
    throw new Error(
      data?.description || `Telegram API error (${res.status}) pada ${method}.`
    );
  }
  return data.result;
}

export async function getTelegramBotInfo(): Promise<TelegramBotInfo> {
  return callTelegram<TelegramBotInfo>("getMe");
}

export async function getTelegramWebhookInfo(): Promise<TelegramWebhookInfo> {
  return callTelegram<TelegramWebhookInfo>("getWebhookInfo");
}

export async function setTelegramWebhook(
  webhookUrl: string,
  secretToken?: string
): Promise<boolean> {
  return callTelegram<boolean>("setWebhook", {
    url: webhookUrl,
    ...(secretToken ? { secret_token: secretToken } : {}),
    allowed_updates: ["message", "callback_query"],
  });
}

export async function sendTelegramMessage(
  chatId: number | string,
  text: string,
  replyMarkup?: TelegramInlineKeyboardMarkup
): Promise<void> {
  await callTelegram("sendMessage", {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

export async function editTelegramMessage(
  chatId: number | string,
  messageId: number,
  text: string
): Promise<void> {
  await callTelegram("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    disable_web_page_preview: true,
  });
}

export async function answerTelegramCallback(
  callbackQueryId: string,
  text?: string
): Promise<void> {
  await callTelegram("answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    ...(text ? { text } : {}),
  });
}

export async function downloadTelegramFileAsBase64(
  fileId: string
): Promise<{ base64: string; mimeType: string }> {
  const token = getBotToken();
  const fileInfo = await callTelegram<{ file_path?: string }>("getFile", {
    file_id: fileId,
  });

  if (!fileInfo.file_path) {
    throw new Error("File gambar tidak ditemukan di server Telegram.");
  }

  const fileUrl = `https://api.telegram.org/file/bot${token}/${fileInfo.file_path}`;
  const res = await fetch(fileUrl);
  if (!res.ok) {
    throw new Error(`Gagal mengunduh gambar dari Telegram (${res.status}).`);
  }

  const arrayBuffer = await res.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString("base64");
  const lowerPath = fileInfo.file_path.toLowerCase();
  const mimeType = lowerPath.endsWith(".png")
    ? "image/png"
    : lowerPath.endsWith(".webp")
      ? "image/webp"
      : "image/jpeg";

  return { base64, mimeType };
}
