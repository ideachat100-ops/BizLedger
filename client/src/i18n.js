export const BUSINESS_CATEGORIES = [
  'Fishing & Marine (Boats)',
  'Agriculture & Farming',
  'Construction & Contracting',
  'Transport & Logistics',
  'Retail & Wholesale Trade',
  'Manufacturing & Production',
  'Food, Catering & Hospitality',
  'Professional Services',
  'Other Business'
];

export function formatMoney(amount, currency = 'Rs.') {
  const num = Number(amount) || 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Math.abs(num));
  return `${num < 0 ? '-' : ''}${currency} ${formatted}`;
}
