"use client";

import { useRef } from "react";
import { Pencil, X } from "lucide-react";
import { updateTenant } from "@/app/actions";
import { ActionForm } from "@/components/action-form";

type TenantEditDialogProps = {
  tenant: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    roomId: string | null;
    moveInDate: string;
  };
  rooms: {
    id: string;
    name: string;
    monthlyRent: number;
    tenant: { id: string } | null;
  }[];
};

function formatMoney(value: number) {
  const currency = process.env.NEXT_PUBLIC_CURRENCY_CODE || "PHP";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

export function TenantEditDialog({ tenant, rooms }: TenantEditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  function closeDialog() {
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        aria-controls={`edit-tenant-${tenant.id}`}
        aria-haspopup="dialog"
        aria-label={`Edit ${tenant.name}`}
        className="icon-summary"
        onClick={() => dialogRef.current?.showModal()}
        ref={triggerRef}
        title={`Edit ${tenant.name}`}
        type="button"
      >
        <Pencil size={15} />
        <span className="sr-only">Edit details</span>
      </button>
      <dialog
        aria-modal="true"
        aria-labelledby={`edit-tenant-title-${tenant.id}`}
        className="tenant-edit-dialog"
        id={`edit-tenant-${tenant.id}`}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            closeDialog();
          }
        }}
        onClose={() => triggerRef.current?.focus()}
        ref={dialogRef}
      >
        <div className="tenant-edit-dialog-header">
          <h2 id={`edit-tenant-title-${tenant.id}`}>Edit tenant</h2>
          <button
            aria-label="Close"
            className="tenant-edit-dialog-close"
            onClick={closeDialog}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        <ActionForm
          action={updateTenant}
          className="form-grid two"
          onSuccess={closeDialog}
        >
          <input type="hidden" name="tenantId" value={tenant.id} />
          <div className="field">
            <label htmlFor={`tenant-name-${tenant.id}`}>Full name</label>
            <input
              autoFocus
              id={`tenant-name-${tenant.id}`}
              name="name"
              defaultValue={tenant.name}
              required
            />
          </div>
          <div className="field">
            <label htmlFor={`tenant-phone-${tenant.id}`}>Phone</label>
            <input
              id={`tenant-phone-${tenant.id}`}
              name="phone"
              type="tel"
              defaultValue={tenant.phone}
              required
            />
          </div>
          <div className="field">
            <label htmlFor={`tenant-email-${tenant.id}`}>Email</label>
            <input
              id={`tenant-email-${tenant.id}`}
              name="email"
              type="email"
              defaultValue={tenant.email ?? ""}
            />
          </div>
          <div className="field">
            <label htmlFor={`tenant-move-in-${tenant.id}`}>Move-in date</label>
            <input
              id={`tenant-move-in-${tenant.id}`}
              name="moveInDate"
              type="date"
              defaultValue={tenant.moveInDate}
              required
            />
          </div>
          <div className="field col-span-2">
            <label htmlFor={`tenant-room-${tenant.id}`}>Room assignment</label>
            <select
              id={`tenant-room-${tenant.id}`}
              name="roomId"
              defaultValue={tenant.roomId ?? ""}
            >
              <option value="">Unassigned</option>
              {rooms
                .filter((room) => !room.tenant || room.id === tenant.roomId)
                .map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name} · {formatMoney(room.monthlyRent)}/mo
                  </option>
                ))}
            </select>
          </div>
          <div className="form-actions col-span-2">
            <button className="button small" type="submit">
              Save changes
            </button>
            <button
              className="button secondary small"
              onClick={closeDialog}
              type="button"
            >
              Cancel
            </button>
          </div>
        </ActionForm>
      </dialog>
    </>
  );
}
