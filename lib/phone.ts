export function normalizePhone(raw: string) {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  let national = digits;
  if (national.length === 11 && (national.startsWith("8") || national.startsWith("7"))) national = national.slice(1);
  if (national.length === 10) return `+7${national}`;
  if (digits.length === 11 && digits.startsWith("7")) return `+${digits}`;
  return "";
}

export function formatPhone(phone: string) {
  const n = normalizePhone(phone);
  if (n.length !== 12) return phone;
  return `+7 (${n.slice(2, 5)}) ${n.slice(5, 8)}-${n.slice(8, 10)}-${n.slice(10, 12)}`;
}
