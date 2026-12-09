// Estimated modification prices are stored as whole US dollars (a digit string, e.g. "4600").
export const MAX_PRICE_DIGITS = 7;

export function priceInput(value) {
  return String(value ?? '').split('.')[0].replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '').slice(0, MAX_PRICE_DIGITS);
}

export function parsePrice(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  const digits = priceInput(value);
  return digits ? Number(digits) : null;
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function formatPrice(value) {
  const amount = parsePrice(value);
  return amount == null ? '' : dollars.format(amount);
}

export function totalPrice(mods) {
  const prices = (Array.isArray(mods) ? mods : []).map(mod => parsePrice(mod?.price)).filter(price => price != null);
  return prices.length ? prices.reduce((sum, price) => sum + price, 0) : null;
}
