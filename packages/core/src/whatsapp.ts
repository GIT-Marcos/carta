export interface WhatsAppLine {
  quantity: number;
  label: string;
  unit?: string | null;
}

export function buildWhatsAppMessage(businessName: string, lines: WhatsAppLine[]): string {
  const header = `Hola ${businessName} 👋`;
  const body = lines
    .map((line) => {
      const unit = line.unit ? ` (${line.unit})` : '';
      return `${line.quantity} × ${line.label}${unit}`;
    })
    .join('\n');
  return body ? `${header}\n${body}` : header;
}

export function whatsappUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}