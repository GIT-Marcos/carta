import { formatPrice } from './money.ts';

export interface WhatsAppLine {
  quantity: number;
  label: string;
  options?: string[];
}

export interface WhatsAppDeliveryDetail {
  label: string;
  fee: number;
}

export interface WhatsAppOrderDetails {
  delivery?: WhatsAppDeliveryDetail;
  total?: number;
}

export function buildWhatsAppMessage(
  businessName: string,
  lines: WhatsAppLine[],
  details?: WhatsAppOrderDetails,
): string {
  const header = `Hola ${businessName} 👋`;
  const body = lines
    .map((line) => {
      let text = `${line.quantity} × ${line.label}`;
      if (line.options && line.options.length > 0) {
        text += '\n' + line.options.map((option) => `   • ${option}`).join('\n');
      }
      return text;
    })
    .join('\n');
  const tail: string[] = [];
  if (details?.delivery) tail.push(`${details.delivery.label}: ${formatPrice(details.delivery.fee)}`);
  if (details?.total !== undefined) tail.push(`Total: ${formatPrice(details.total)}`);
  const text = [body, ...tail].filter(Boolean).join('\n');
  return text ? `${header}\n${text}` : header;
}

export function whatsappUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
