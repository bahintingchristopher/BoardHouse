export type Utility = "water" | "electric";

export type MeterCalculation =
  | { status: "needs_review"; usage: null; amount: null }
  | { status: "posted"; usage: number; amount: number };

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
