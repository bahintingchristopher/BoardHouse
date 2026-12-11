"use client";

import { useEffect, useState } from "react";
import { updateCharge } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { formatDueDate } from "@/lib/billing";
import type { getDashboardData } from "@/lib/dashboard-data";

type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;
type UtilityCharge = Omit<DashboardData["charges"][number], "type"> & {
  type: "water" | "electric";
};

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function UtilityTransactions({
  charges,
  initialPeriod,
}: {
  charges: UtilityCharge[];
  initialPeriod: string;
}) {
  const [month, setMonth] = useState(initialPeriod.slice(5, 7));
  const [year, setYear] = useState(initialPeriod.slice(0, 4));
  const [period, setPeriod] = useState(initialPeriod);
  const [billToPrint, setBillToPrint] = useState<UtilityCharge | null>(null);
  const years = Array.from(
    new Set([
      initialPeriod.slice(0, 4),
      ...charges.map((charge) => charge.period.slice(0, 4)),
    ]),
  ).sort((left, right) => right.localeCompare(left));
  const periodCharges = charges.filter((charge) => charge.period === period);
  const billableCharges = periodCharges.filter(
    (charge) => charge.status !== "needs_review",
  );
  const totalPaid = billableCharges.reduce((total, charge) => total + charge.paid, 0);
  const totalUnpaid = billableCharges.reduce(
    (total, charge) => total + charge.balance,
    0,
  );

  useEffect(() => {
    function clearPrintBill() {
      setBillToPrint(null);
    }

    window.addEventListener("afterprint", clearPrintBill);
    return () => window.removeEventListener("afterprint", clearPrintBill);
  }, []);

  function printBill(charge: UtilityCharge) {
    setBillToPrint(charge);
    window.requestAnimationFrame(() => window.print());
  }

  return (
    <>
      <section className="utility-overview panel">
        <div className="panel-header utility-overview-header">
          <div>
            <h2>Financial overview for {formatPeriod(period)}</h2>
            <p className="panel-subtitle">
              Utility payments and outstanding balances for this month
            </p>
          </div>
          <form
            className="utility-filters"
            onSubmit={(event) => {
              event.preventDefault();
              setPeriod(`${year}-${month}`);
            }}
          >
            <div className="field">
              <label htmlFor="utility-month">Select month</label>
              <select
                id="utility-month"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
              >
                {months.map((label, index) => (
                  <option key={label} value={String(index + 1).padStart(2, "0")}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="utility-year">Select year</label>
              <select
                id="utility-year"
                value={year}
                onChange={(event) => setYear(event.target.value)}
              >
                {years.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
            <button className="button small" type="submit">
              Filter overview
            </button>
          </form>
        </div>
        <div className="utility-summary-grid">
          <div className="utility-summary unpaid">
            <span>Total unpaid</span>
            <strong>{formatMoney(totalUnpaid)}</strong>
          </div>
          <div className="utility-summary paid">
            <span>Total paid</span>
            <strong>{formatMoney(totalPaid)}</strong>
          </div>
        </div>
      </section>

      <div className="utility-transaction-grid">
        <UtilityChargeTable
          title="Water transactions"
          unit="m³"
          type="water"
          period={period}
          charges={periodCharges.filter((charge) => charge.type === "water")}
          onPrint={printBill}
        />
        <UtilityChargeTable
          title="Electricity transactions"
          unit="kWh"
          type="electric"
          period={period}
          charges={periodCharges.filter((charge) => charge.type === "electric")}
          onPrint={printBill}
        />
      </div>

      {billToPrint && (
        <UtilityPrintBill
          charge={billToPrint}
          previousCharges={charges.filter(
            (charge) =>
              charge.tenantId === billToPrint.tenantId &&
              charge.type === billToPrint.type &&
              charge.period < billToPrint.period &&
              charge.status !== "needs_review" &&
              charge.balance > 0,
          )}
        />
      )}
    </>
  );
}

function UtilityChargeTable({
  title,
  unit,
  type,
  period,
  charges,
  onPrint,
}: {
  title: string;
  unit: string;
  type: UtilityCharge["type"];
  period: string;
  charges: UtilityCharge[];
  onPrint: (charge: UtilityCharge) => void;
}) {
  return (
    <section className="panel utility-transactions">
      <div className="panel-header">
        <div>
          <h2>{title}</h2>
          <p className="panel-subtitle">{formatPeriod(period)}</p>
        </div>
      </div>
      {charges.length === 0 ? (
        <div className="empty-state">
          No {type === "water" ? "water" : "electricity"} transactions for this
          month.
        </div>
      ) : (
        <div
          className="utility-table"
          role="table"
          aria-label={title}
        >
          <div className="utility-table-head" role="row">
            <span role="columnheader">Date</span>
            <span role="columnheader">Period</span>
            <span role="columnheader">Tenant</span>
            <span role="columnheader">Previous</span>
            <span role="columnheader">Current</span>
            <span role="columnheader">Usage</span>
            <span role="columnheader">Total</span>
            <span role="columnheader">Status</span>
            <span role="columnheader">Actions</span>
          </div>
          <div role="rowgroup">
            {charges.map((charge) => (
              <div
                className="utility-table-row"
                data-record-key={charge.id}
                key={charge.id}
                role="row"
              >
                <span data-label="Date" role="cell">
                  {charge.createdAt}
                </span>
                <span className="utility-period" data-label="Period" role="cell">
                  {formatPeriod(charge.period)}
                </span>
                <span className="utility-tenant" data-label="Tenant" role="cell">
                  <strong>{charge.tenantName}</strong>
                  <small>{charge.roomName}</small>
                </span>
                <span data-label="Previous" role="cell">
                  {formatReading(charge.previousReading)} {unit}
                </span>
                <span data-label="Current" role="cell">
                  {formatReading(charge.currentReading)} {unit}
                </span>
                <span data-label="Usage" role="cell">
                  {formatReading(charge.usage)} {unit}
                </span>
                <strong className="utility-total" data-label="Total" role="cell">
                  {charge.amount === null ? "—" : formatMoney(charge.amount)}
                </strong>
                <span data-label="Status" role="cell">
                  <span className={`status-pill ${charge.status}`}>
                    {statusLabel(charge.status)}
                  </span>
                </span>
                <div className="utility-row-actions" role="cell">
                  <button
                    className="button secondary small"
                    disabled={charge.status === "needs_review"}
                    onClick={() => onPrint(charge)}
                    type="button"
                  >
                    Print
                  </button>
                  <details className="utility-edit-details">
                    <summary className="button secondary small">Edit</summary>
                    <ActionForm
                      action={updateCharge}
                      className="form-grid three utility-edit-form"
                    >
                      <input type="hidden" name="chargeId" value={charge.id} />
                      <div className="field">
                        <label htmlFor={`utility-description-${charge.id}`}>
                          Description
                        </label>
                        <input
                          id={`utility-description-${charge.id}`}
                          name="description"
                          defaultValue={charge.description}
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`utility-period-${charge.id}`}>
                          Billing month
                        </label>
                        <input
                          id={`utility-period-${charge.id}`}
                          name="period"
                          type="month"
                          defaultValue={charge.period}
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`utility-due-${charge.id}`}>
                          Due date
                        </label>
                        <input
                          id={`utility-due-${charge.id}`}
                          name="dueDate"
                          type="date"
                          defaultValue={charge.dueDate}
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`utility-previous-${charge.id}`}>
                          Previous ({unit})
                        </label>
                        <input
                          id={`utility-previous-${charge.id}`}
                          name="previousReading"
                          type="number"
                          min="0"
                          step="0.001"
                          defaultValue={charge.previousReading ?? ""}
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`utility-current-${charge.id}`}>
                          Current ({unit})
                        </label>
                        <input
                          id={`utility-current-${charge.id}`}
                          name="currentReading"
                          type="number"
                          min="0"
                          step="0.001"
                          defaultValue={charge.currentReading ?? ""}
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`utility-rate-${charge.id}`}>
                          Rate / {unit}
                        </label>
                        <input
                          id={`utility-rate-${charge.id}`}
                          name="rate"
                          type="number"
                          min="0"
                          step="0.0001"
                          defaultValue={charge.rate ?? ""}
                          required
                        />
                      </div>
                      <div className="form-actions">
                        <button className="button small" type="submit">
                          Save changes
                        </button>
                      </div>
                    </ActionForm>
                  </details>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function UtilityPrintBill({
  charge,
  previousCharges,
}: {
  charge: UtilityCharge;
  previousCharges: UtilityCharge[];
}) {
  const previousBalance = previousCharges.reduce(
    (total, previousCharge) => total + previousCharge.balance,
    0,
  );
  const previousCount = previousCharges.length;
  const unit = charge.type === "water" ? "m³" : "kWh";
  const title =
    charge.type === "water" ? "Individual Water Consumption" : "Individual Electricity Consumption";

  return (
    <article
      aria-hidden="true"
      className="utility-print-sheet active"
    >
      <div className={`utility-print-accent ${charge.type}`} />
      <div className="utility-print-brand">STAYLEDGER</div>
      <h1>{title}</h1>
      <p className="utility-print-date">Date: {charge.createdAt}</p>

      <div className="utility-print-details">
        <div>
          <span>Tenant</span>
          <strong>{charge.tenantName}</strong>
        </div>
        <div>
          <span>Room / Meter</span>
          <strong>{charge.roomName}</strong>
        </div>
        <div>
          <span>Billing period</span>
          <strong>{formatPeriod(charge.period)}</strong>
        </div>
        <div>
          <span>Due date</span>
          <strong>{formatDueDate(charge.dueDate)}</strong>
        </div>
      </div>

      <div className="utility-print-readings">
        <div>
          <span>Present reading</span>
          <strong>
            {formatReading(charge.currentReading)} {unit}
          </strong>
        </div>
        <div>
          <span>Previous reading</span>
          <strong>
            {formatReading(charge.previousReading)} {unit}
          </strong>
        </div>
        <div>
          <span>Total consumption</span>
          <strong>
            {formatReading(charge.usage)} {unit}
          </strong>
        </div>
      </div>

      <div className="utility-print-amounts">
        <div>
          <span>Rate per {unit}</span>
          <strong>
            {charge.rate === null ? "—" : `${formatMoney(charge.rate, 4)} / ${unit}`}
          </strong>
        </div>
        <div>
          <span>Current bill amount</span>
          <strong>{charge.amount === null ? "—" : formatMoney(charge.amount)}</strong>
        </div>
        {charge.paid > 0 && (
          <div>
            <span>Paid toward current bill</span>
            <strong>{formatMoney(charge.paid)}</strong>
          </div>
        )}
        <div className="utility-print-previous">
          <span>Previous unpaid bills ({previousCount})</span>
          <strong>{formatMoney(previousBalance)}</strong>
        </div>
      </div>

      <div className="utility-print-total">
        <span>Total amount due</span>
        <strong>{formatMoney(charge.balance + previousBalance)}</strong>
      </div>
      <p className="utility-print-note">
        Please settle this bill by the due date. Thank you!
      </p>
    </article>
  );
}

function formatPeriod(value: string) {
  if (!/^\d{4}-\d{2}$/.test(value)) {
    return "No billing period";
  }
  const [year, month] = value.split("-");
  return `${months[Number(month) - 1]} ${year}`;
}

function formatMoney(value: number, maximumFractionDigits = 2) {
  const currency = process.env.NEXT_PUBLIC_CURRENCY_CODE || "PHP";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
    maximumFractionDigits,
  }).format(value);
}

function formatReading(value: number | null) {
  return value === null
    ? "—"
    : new Intl.NumberFormat("en-PH", {
        maximumFractionDigits: 3,
      }).format(value);
}

function statusLabel(status: UtilityCharge["status"]) {
  return {
    due: "Due",
    overdue: "Overdue",
    partial: "Partial",
    paid: "Paid",
    needs_review: "Review",
  }[status];
}
