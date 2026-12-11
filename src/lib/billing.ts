export type Utility = "water" | "electric";

export type MeterCalculation =
  | { status: "needs_review"; usage: null; amount: null }
  | { status: "posted"; usage: number; amount: number };

const billingTimeZone = "Asia/Manila";

function getBillingDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: billingTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
    day: Number(parts.find((part) => part.type === "day")?.value),
  };
}

export function getPreviousBillingPeriod(date = new Date()) {
  const { year, month } = getBillingDateParts(date);
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
}

export function getDueDateAfterEncoding(date = new Date()) {
  const { year, month, day } = getBillingDateParts(date);
  return new Date(Date.UTC(year, month - 1, day + 5))
    .toISOString()
    .slice(0, 10);
}

export function formatDueDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return "No due date";
  }

  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-PH", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function calculateMeterCharge(
  previousReading: number,
  currentReading: number,
  rate: number,
): MeterCalculation {
  if (
    !Number.isFinite(previousReading) ||
    !Number.isFinite(currentReading) ||
    !Number.isFinite(rate) ||
    previousReading < 0 ||
    currentReading < 0 ||
    rate < 0
  ) {
    throw new Error("Meter readings and rate must be non-negative numbers.");
  }

  if (currentReading < previousReading) {
    return { status: "needs_review", usage: null, amount: null };
  }

  const usage = Number((currentReading - previousReading).toFixed(3));
  const amount = Math.round((usage * rate + Number.EPSILON) * 100) / 100;
  return { status: "posted", usage, amount };
}
