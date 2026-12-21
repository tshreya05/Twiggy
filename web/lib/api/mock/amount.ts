const PREFIXED = /(?:\u20B9|\brs\.?)\s*(\d[\d,]*\d|\d)/i;
const ANY = /(\d[\d,]*\d|\d)/;

export function parseAmount(text: string): number | null {
  const m = PREFIXED.exec(text) ?? ANY.exec(text);
  return m ? Number(m[1].replace(/,/g, "")) : null;
}
