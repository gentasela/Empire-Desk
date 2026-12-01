// Pure member helpers: no Angular, so they're easy to test.

// WhatsApp "click to chat" link: https://wa.me/ + the number with digits only
// (no "+", no spaces), e.g. "+389 70 123 456" → "https://wa.me/38970123456"
export function whatsappLink(phone: string): string {
  return `https://wa.me/${phone.replace(/\D/g, '')}`; // \D = everything that is not a digit
}

// Initials for the gold circle when there's no photo:
// first letter of the first and the last name, e.g. "Arta Krasniqi" → "AK"
export function initials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean); // split on spaces
  if (words.length === 0) return '?';
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : ''; // one word → one letter
  return (first + last).toLocaleUpperCase();
}

// The ":id" from the address as a number, or null if it isn't a real id
// (e.g. /members/abc). Then we show "doesn't exist" without asking the backend.
export function parseMemberId(text: string): number | null {
  if (!/^\d+$/.test(text)) return null; // only digits
  const id = Number(text);
  return id > 0 && Number.isSafeInteger(id) ? id : null;
}

// A phone number written for reading. Macedonian numbers (+389 and 8 digits) are
// grouped like people say them: "+38970000003" → "+389 70 000 003".
// Other numbers are shown as they are. The links (tel:, wa.me) keep the raw number.
export function formatPhone(phone: string): string {
  const match = /^\+389(\d{8})$/.exec(phone.replace(/\s/g, '')); // the 8 digits after +389
  if (!match) return phone;
  const digits = match[1]; // "70000003"
  return `+389 ${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
}
