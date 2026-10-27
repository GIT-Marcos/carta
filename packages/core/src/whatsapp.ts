export interface WhatsAppLine {
  quantity: number;
  label: string;
  unit?: string | null;
  options?: string[];
}

export function buildWhatsAppMessage(businessName: string, lines: WhatsAppLine[]): string {
  const header = `Hola ${businessName} 👋`;
  const body = lines
    .map((line) => {
      const unit = line.unit && line.unit !== 'unidad' ? ` (${line.unit})` : '';
      let text = `${line.quantity} × ${line.label}${unit}`;
      if (line.options && line.options.length > 0) {
        text += '\n' + line.options.map((option) => `   • ${option}`).join('\n');
      }
      return text;
    })
    .join('\n');
  return body ? `${header}\n${body}` : header;
}

export function whatsappUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}