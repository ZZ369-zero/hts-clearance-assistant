// Formal entries, class 499 only. A new fiscal year must be verified before use.
export const formalMpf = [
  {
    from: "2025-10-01", through: "2026-09-30", fiscalYear: 2026,
    rate: 0.3464, min: 33.58, max: 651.50,
    url: "https://content.govdelivery.com/attachments/USDHSCBP/2025/09/05/file_attachments/3379806/COBRA%20Fees%20Effective%20October%201.pdf"
  },
  {
    from: "2026-10-01", through: "2027-09-30", fiscalYear: 2027,
    rate: 0.3464, min: 34.58, max: 670.86,
    url: "https://www.govinfo.gov/content/pkg/FR-2026-07-31/html/2026-15530.htm"
  }
];

export function easternDay(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(date);
}

export function mpfSchedule(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day) return null;
  return formalMpf.find(rule => rule.from <= day && day <= rule.through) || null;
}

export function formalMpfAmount(value, rule) {
  if (!rule || !Number.isFinite(value) || value <= 0) return 0;
  const amount = Math.min(rule.max, Math.max(rule.min, value * rule.rate / 100));
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}
