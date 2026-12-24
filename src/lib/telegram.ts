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
    allowed_updates: ["message"],
  });
}

export async function sendTelegramMessage(
  chatId: number | string,
  text: string
): Promise<void> {
  await callTelegram("sendMessage", {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
  });
}
