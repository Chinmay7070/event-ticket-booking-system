/** Money is integer paise everywhere; rupees exist only on screen. */

const rupees = (fractionDigits: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });

const whole = rupees(0);
const withPaise = rupees(2);

/** 15000000 -> "₹1,50,000". Paise are shown only when there are any. */
export function formatPaise(paise: number): string {
  return (paise % 100 === 0 ? whole : withPaise).format(paise / 100);
}

/** What a user typed, in rupees, as whole paise. Undefined when it is not an amount. */
export function rupeesToPaise(input: string): number | undefined {
  const value = Number(input.trim() || NaN);
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : undefined;
}
