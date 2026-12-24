/**
 * Normalizes a WhatsApp phone number to E.164 digits without '+' (e.g. "6281234567890").
 * Defaults leading '0' to Indonesian country code '62'.
 */
export function normalizeWhatsAppPhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8")) {
    digits = `62${digits}`;
  }

  if (digits.length < 9 || digits.length > 15) {
    return null;
  }

  return digits;
}

export function formatWhatsAppDisplay(normalizedDigits: string): string {
  if (normalizedDigits.startsWith("62")) {
    return `+62 ${normalizedDigits.slice(2)}`;
  }
  return `+${normalizedDigits}`;
}
