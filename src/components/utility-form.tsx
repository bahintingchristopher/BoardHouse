"use client";

import { useState } from "react";
import { createUtilityCharge } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import {
  calculateMeterCharge,
  getPreviousBillingPeriod,
  type Utility,
} from "@/lib/billing";

type UtilityRoom = {
  id: string;
  name: string;
  tenant: { name: string } | null;
};

type LatestReading = {
  key: string;
  reading: number;
};

function monthValue() {
  return getPreviousBillingPeriod();
}

export function UtilityForm({
  rooms,
  latestReadings,
}: {
  rooms: UtilityRoom[];
  latestReadings: LatestReading[];
}) {
  const [utility, setUtility] = useState<Utility>("water");
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? "");
  const [previousReading, setPreviousReading] = useState(() =>
    String(
      latestReadings.find((reading) => reading.key === `${rooms[0]?.id}:water`)
        ?.reading ?? 0,
    ),
  );
  const [currentReading, setCurrentReading] = useState("");
  const [rate, setRate] = useState("");
  const [period, setPeriod] = useState(monthValue);
  const selectedRoom = rooms.find((room) => room.id === roomId);
  const previous = Number(previousReading);
  const current = Number(currentReading);
  const unitRate = Number(rate);
  const calculation =
    currentReading &&
    rate &&
    Number.isFinite(previous) &&
    Number.isFinite(current) &&
    Number.isFinite(unitRate) &&
    previous >= 0 &&
    current >= 0 &&
    unitRate >= 0
      ? calculateMeterCharge(previous, current, unitRate)
      : null;
  const unit = utility === "water" ? "m³" : "kWh";

  function updateSelection(nextRoomId: string, nextUtility: Utility) {
    setRoomId(nextRoomId);
    setUtility(nextUtility);
    setPreviousReading(
      String(
        latestReadings.find(
          (reading) => reading.key === `${nextRoomId}:${nextUtility}`,
        )?.reading ?? 0,
      ),
    );
  }

  if (rooms.length === 0) {
    return (
      <div className="empty-state">
        Add a tenant and assign them a room before entering utility readings.
      </div>
    );
  }

  return (
    <ActionForm action={createUtilityCharge}>
      <div className="form-grid two">
        <div className="field">
          <label htmlFor="utility">Utility</label>
          <select
            id="utility"
            name="utility"
            value={utility}
            onChange={(event) =>
              updateSelection(
                roomId,
                event.target.value === "electric" ? "electric" : "water",
              )
            }
          >
            <option value="water">Water · m³</option>
            <option value="electric">Electricity · kWh</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="roomId">Room and tenant</label>
          <select
            id="roomId"
            name="roomId"
            value={roomId}
            onChange={(event) => updateSelection(event.target.value, utility)}
          >
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name} · {room.tenant?.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="period">Billing month</label>
          <input
            id="period"
            name="period"
            type="month"
            required
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="rate">Rate per {unit}</label>
          <input
            id="rate"
            name="rate"
            type="number"
            min="0"
            step="0.0001"
            placeholder="0.00"
            required
            value={rate}
            onChange={(event) => setRate(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="previousReading">Previous reading ({unit})</label>
          <input
            id="previousReading"
            name="previousReading"
            type="number"
            min="0"
            step="0.001"
            required
            value={previousReading}
            onChange={(event) => setPreviousReading(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="currentReading">Current reading ({unit})</label>
          <input
            id="currentReading"
            name="currentReading"
            type="number"
            min="0"
            step="0.001"
            placeholder="Enter meter reading"
            required
            value={currentReading}
            onChange={(event) => setCurrentReading(event.target.value)}
          />
        </div>
      </div>
      {calculation && (
        <div
          className={
            calculation.status === "needs_review"
              ? "notice"
              : "utility-preview"
          }
          role="status"
        >
          {calculation.status === "needs_review" ? (
            "Current reading is lower than the previous one. This will be saved for admin review and will not be billed yet."
          ) : (
            <>
              <span>
                {selectedRoom?.name} · {calculation.usage} {unit} × {rate}
              </span>
              <strong>{formatMoney(calculation.amount)}</strong>
            </>
          )}
        </div>
      )}
      <div className="form-actions">
        <button className="button small" type="submit">
          Save {utility === "water" ? "water" : "electricity"} reading
        </button>
        <span className="muted text-xs">
          One reading per tenant, utility, and month.
        </span>
      </div>
    </ActionForm>
  );
}

function formatMoney(value: number) {
  const currency = process.env.NEXT_PUBLIC_CURRENCY_CODE || "PHP";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
  }).format(value);
}
