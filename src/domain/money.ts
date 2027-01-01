import type { Kopiykas } from './trip';

/** Reads "1 250,50" as 125050. Works on the text, without floating-point numbers. */
export function parseMoney(text: string): Kopiykas | null {
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text.replace(/\s/g, ''));
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null;
}

export function formatMoney(amount: Kopiykas): string {
  const absolute = Math.abs(amount);
  const whole = String(Math.floor(absolute / 100)).replace(/\B(?=(\d{3})+$)/g, ' ');
  const fraction = absolute % 100;
  return `${amount < 0 ? '−' : ''}${whole}${fraction ? `.${String(fraction).padStart(2, '0')}` : ''} ₴`;
}
