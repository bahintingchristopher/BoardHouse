import {
  ArrowUpRight,
  BookOpenCheck,
  Building2,
  CalendarDays,
  CircleDollarSign,
  DoorOpen,
  Droplets,
  Gauge,
  Pencil,
  Plus,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import Link from "next/link";
import {
  archiveTenant,
  assignTenantRoom,
  createRentCharge,
  createRoom,
  createTenant,
  deleteArchivedTenant,
  moveOutTenant,
  recordPayment,
  resolveMeterReview,
  restoreTenant,
  updateCharge,
  updatePayment,
  updateRoom,
  updateTenant,
} from "@/app/actions";
import {
  ActionFeedbackNotice,
  ActionForm,
} from "@/components/action-form";
import { AccountMenu } from "@/components/account-menu";
import {
  RecordSearch,
  RecordSearchProvider,
  SearchPageStatus,
  SearchableRecord,
  type SearchRecord,
} from "@/components/record-search";
import { UtilityForm } from "@/components/utility-form";
import { getDashboardData } from "@/lib/dashboard-data";

type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;
type Charge = DashboardData["charges"][number];
export type DashboardPage = "overview" | "rooms" | "tenants" | "utilities" | "ledger";

const pageInfo: Record<
  DashboardPage,
  { label: string; eyebrow: string; heading: string; description: string }
> = {
  overview: {
    label: "Overview",
    eyebrow: "PROPERTY OVERVIEW",
    heading: "Good morning",
    description: "Here's what's happening with your rooms and payments.",
  },
  rooms: {
    label: "Rooms",
    eyebrow: "ROOM MANAGEMENT",
    heading: "Rooms",
    description: "Manage room availability, occupancy, and monthly rent.",
  },
  tenants: {
    label: "Tenants",
    eyebrow: "TENANT MANAGEMENT",
    heading: "Tenants",
    description: "Manage tenant records and their room assignments.",
  },
  utilities: {
    label: "Utilities",
    eyebrow: "UTILITY BILLING",
    heading: "Utilities",
    description: "Calculate water and electricity charges from meter readings.",
  },
  ledger: {
    label: "Rent & ledger",
    eyebrow: "BILLING",
    heading: "Rent & payment ledger",
    description: "Review monthly charges, payments, and outstanding balances.",
  },
};

function formatMoney(value: number) {
  const currency = process.env.NEXT_PUBLIC_CURRENCY_CODE || "PHP";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function statusLabel(status: Charge["status"]) {
  return {
    due: "Due",
    overdue: "Overdue",
    partial: "Partial",
    paid: "Paid",
    needs_review: "Review",
  }[status];
}

function tenantRentAmount(
  tenant: DashboardData["tenants"][number],
  rooms: DashboardData["rooms"],
) {
  const rent = rooms.find((room) => room.id === tenant.roomId)?.monthlyRent;
  return rent === undefined ? "—" : formatMoney(rent);
}

function ChargeItem({ charge, today }: { charge: Charge; today: string }) {
  const isUtility = charge.type === "water" || charge.type === "electric";
  const unit = charge.type === "water" ? "m³" : "kWh";
  return (
    <div className="ledger-item" data-record-key={charge.id} role="row">
      <div role="cell">
        <div className="ledger-title">{charge.description}</div>
        <div className="ledger-subtitle">
          {charge.tenantName} · {charge.roomName}
        </div>
      </div>
      <div role="cell">
        <div className="ledger-title">{charge.period}</div>
        <div className="ledger-subtitle">Due {charge.dueDate}</div>
      </div>
      <div role="cell">
        <span className={`status-pill ${charge.status}`}>
          {statusLabel(charge.status)}
        </span>
        <div className="ledger-subtitle">
          {charge.paid > 0 ? `${formatMoney(charge.paid)} paid` : ""}
        </div>
      </div>
      <div className="ledger-amount" role="cell">
        {charge.status === "needs_review"
          ? "—"
          : formatMoney(charge.amount)}
      </div>
      <div className="ledger-actions" role="cell">
        <details className="details-form">
          <summary
            aria-label="Edit charge"
            className="icon-summary"
            title="Edit charge"
          >
            <Pencil size={15} />
            <span className="sr-only">Edit charge</span>
          </summary>
          <ActionForm action={updateCharge} className="form-grid three">
            <input type="hidden" name="chargeId" value={charge.id} />
            <div className="field">
              <label htmlFor={`charge-description-${charge.id}`}>
                Description
              </label>
              <input
                id={`charge-description-${charge.id}`}
                name="description"
                defaultValue={charge.description}
                required
              />
            </div>
            <div className="field">
              <label htmlFor={`charge-period-${charge.id}`}>Billing month</label>
              <input
                id={`charge-period-${charge.id}`}
                name="period"
                type="month"
                defaultValue={charge.period}
                required
              />
            </div>
            <div className="field">
              <label htmlFor={`charge-due-${charge.id}`}>Due date</label>
              <input
                id={`charge-due-${charge.id}`}
                name="dueDate"
                type="date"
                defaultValue={charge.dueDate}
                required
              />
            </div>
            {isUtility ? (
              <>
                <div className="field">
                  <label htmlFor={`charge-previous-${charge.id}`}>
                    Previous ({unit})
                  </label>
                  <input
                    id={`charge-previous-${charge.id}`}
                    name="previousReading"
                    type="number"
                    min="0"
                    step="0.001"
                    defaultValue={charge.previousReading ?? ""}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor={`charge-current-${charge.id}`}>
                    Current ({unit})
                  </label>
                  <input
                    id={`charge-current-${charge.id}`}
                    name="currentReading"
                    type="number"
                    min="0"
                    step="0.001"
                    defaultValue={charge.currentReading ?? ""}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor={`charge-rate-${charge.id}`}>
                    Rate / {unit}
                  </label>
                  <input
                    id={`charge-rate-${charge.id}`}
                    name="rate"
                    type="number"
                    min="0"
                    step="0.0001"
                    defaultValue={charge.rate ?? ""}
                    required
                  />
                </div>
              </>
            ) : (
              <div className="field">
                <label htmlFor={`charge-amount-${charge.id}`}>Amount</label>
                <input
                  id={`charge-amount-${charge.id}`}
                  name="amount"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={charge.amount}
                  required
                />
              </div>
            )}
            <div className="form-actions">
              <button className="button small" type="submit">
                Save charge
              </button>
            </div>
          </ActionForm>
        </details>
        {charge.payments.map((payment) => (
          <details className="details-form" key={payment.id}>
            <summary>
              <Pencil size={13} />
              <span>
                Edit payment · {formatMoney(payment.amount)} · {payment.paidAt}
              </span>
            </summary>
            <ActionForm action={updatePayment} className="mini-form">
              <input type="hidden" name="paymentId" value={payment.id} />
              <div className="field">
                <label htmlFor={`payment-amount-${payment.id}`}>Amount</label>
                <input
                  id={`payment-amount-${payment.id}`}
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  defaultValue={payment.amount.toFixed(2)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor={`payment-date-${payment.id}`}>Paid on</label>
                <input
                  id={`payment-date-${payment.id}`}
                  name="paidAt"
                  type="date"
                  defaultValue={payment.paidAt}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor={`payment-note-${payment.id}`}>Note</label>
                <input
                  id={`payment-note-${payment.id}`}
                  name="note"
                  defaultValue={payment.note ?? ""}
                  maxLength={160}
                />
              </div>
              <button className="button small" type="submit">
                Save Payment
              </button>
            </ActionForm>
          </details>
        ))}
        {charge.status !== "needs_review" && charge.balance > 0 && (
          <details className="details-form">
            <summary>Record payment</summary>
            <ActionForm action={recordPayment} className="mini-form">
              <input type="hidden" name="chargeId" value={charge.id} />
              <div className="field">
                <label htmlFor={`payment-${charge.id}`}>Amount</label>
                <input
                  id={`payment-${charge.id}`}
                  name="amount"
                  type="number"
                  min="0.01"
                  max={charge.balance.toFixed(2)}
                  step="0.01"
                  defaultValue={charge.balance.toFixed(2)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor={`paidAt-${charge.id}`}>Paid on</label>
                <input
                  id={`paidAt-${charge.id}`}
                  name="paidAt"
                  type="date"
                  defaultValue={today}
                  required
                />
              </div>
              <button className="button small" type="submit">
                Save Payment
              </button>
            </ActionForm>
          </details>
        )}
      </div>
    </div>
  );
}

function MeterReview({ charge }: { charge: Charge }) {
  if (
    charge.previousReading === null ||
    charge.currentReading === null ||
    charge.rate === null
  ) {
    return null;
  }

  const unit = charge.type === "water" ? "m³" : "kWh";
  return (
    <div className="review-card" data-record-key={charge.id} role="row">
      <div role="cell">
        <div className="ledger-title">{charge.description}</div>
        <div className="ledger-subtitle">
          {charge.tenantName} · {charge.roomName}
        </div>
      </div>
      <p role="cell">
        The meter reading is lower than the previous reading. Confirm whether
        it reset or correct the values below.
      </p>
      <span className="status-pill needs_review" role="cell">Needs review</span>
      <details className="review-actions" role="cell">
        <summary className="panel-link">Review readings</summary>
        <ActionForm action={resolveMeterReview} className="form-grid three">
          <input type="hidden" name="chargeId" value={charge.id} />
          <div className="field">
            <label htmlFor={`previous-${charge.id}`}>Previous ({unit})</label>
            <input
              id={`previous-${charge.id}`}
              name="previousReading"
              type="number"
              min="0"
              step="0.001"
              defaultValue={charge.previousReading}
              required
            />
          </div>
          <div className="field">
            <label htmlFor={`current-${charge.id}`}>Current ({unit})</label>
            <input
              id={`current-${charge.id}`}
              name="currentReading"
              type="number"
              min="0"
              step="0.001"
              defaultValue={charge.currentReading}
              required
            />
          </div>
          <div className="field">
            <label htmlFor={`rate-${charge.id}`}>Rate / {unit}</label>
            <input
              id={`rate-${charge.id}`}
              name="rate"
              type="number"
              min="0"
              step="0.0001"
              defaultValue={charge.rate}
              required
            />
          </div>
          <div className="form-actions">
            <button className="button small" type="submit">
              Confirm and create charge
            </button>
          </div>
        </ActionForm>
      </details>
    </div>
  );
}

export function Dashboard({
  data,
  page,
}: {
  data: DashboardData;
  page: DashboardPage;
}) {
  const activePage = pageInfo[page];
  const dateToday = new Date().toISOString().slice(0, 10);
  const currentMonth = dateToday.slice(0, 7);
  const nextMonthDueDate = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 10),
  )
    .toISOString()
    .slice(0, 10);
  const occupancy =
    data.stats.roomCount === 0
      ? 0
      : Math.round((data.stats.occupiedCount / data.stats.roomCount) * 100);
  const occupiedRooms = data.rooms.filter((room) => room.tenant);
  const activeTenants = data.tenants.filter((tenant) => tenant.roomId);
  const pendingReviews = data.charges.filter(
    (charge) => charge.status === "needs_review",
  );
  const currentCharges = data.charges.filter(
    (charge) =>
      charge.period === currentMonth && charge.status !== "needs_review",
  );
  const searchRecords: SearchRecord[] = [
    ...data.tenants.map((tenant) => ({
      id: tenant.id,
      type: "Tenant" as const,
      title: tenant.name,
      detail: `${tenant.phone} ${tenant.email ?? ""} ${tenant.roomName ?? "Unassigned"}`,
      href: "/tenants",
    })),
    ...data.archivedTenants.map((tenant) => ({
      id: tenant.id,
      type: "Tenant" as const,
      title: tenant.name,
      detail: `Archived · ${tenant.phone} ${tenant.email ?? ""}`,
      href: "/tenants",
    })),
    ...data.rooms.map((room) => ({
      id: room.id,
      type: "Room" as const,
      title: room.name,
      detail: `${formatMoney(room.monthlyRent)} per month ${room.tenant?.name ?? "Available"}`,
      href: "/rooms",
    })),
    ...data.charges.flatMap((charge) => [
      {
        id: charge.id,
        type: "Charge" as const,
        title: charge.description,
        detail: `${charge.tenantName} ${charge.roomName} ${charge.period} ${charge.dueDate} ${formatMoney(charge.amount)} ${charge.previousReading ?? ""} ${charge.currentReading ?? ""} ${charge.rate ?? ""} ${charge.usage ?? ""}`,
        href: "/ledger",
      },
      ...charge.payments.map((payment) => ({
        id: payment.id,
        type: "Payment" as const,
        title: `${formatMoney(payment.amount)} payment`,
        detail: `${charge.tenantName} ${charge.description} ${payment.paidAt} ${payment.note ?? ""}`,
        href: "/ledger",
      })),
    ]),
  ];
  const searchTextByRecord = new Map(
    searchRecords.map((record) => [
      `${record.type}:${record.id}`,
      `${record.type} ${record.title} ${record.detail}`,
    ]),
  );
  const searchText = (type: SearchRecord["type"], id: string) =>
    searchTextByRecord.get(`${type}:${id}`) ?? "";
  const pageSearchRecords =
    page === "overview"
      ? searchRecords
      : page === "utilities"
        ? searchRecords.filter(
            (record) =>
              record.type === "Charge" &&
              pendingReviews.some((charge) => charge.id === record.id),
          )
        : searchRecords.filter(
            (record) =>
              record.href ===
              (page === "rooms"
                ? "/rooms"
                : page === "tenants"
                  ? "/tenants"
                  : "/ledger"),
          );

  return (
    <RecordSearchProvider>
    <div className="app-layout">
      <aside className="sidebar">
        <Link className="brand" href="/">
          <span className="brand-mark">S</span>
          <span className="brand-name">
            StayLedger
            <span className="brand-subtitle">Property manager</span>
          </span>
        </Link>
        <p className="nav-label">Workspace</p>
        <nav className="nav-list" aria-label="Main navigation">
          {(
            [
              { page: "overview", href: "/", label: "Overview", Icon: Building2 },
              { page: "rooms", href: "/rooms", label: "Rooms", Icon: DoorOpen },
              { page: "tenants", href: "/tenants", label: "Tenants", Icon: Users },
              { page: "utilities", href: "/utilities", label: "Utilities", Icon: Gauge },
              { page: "ledger", href: "/ledger", label: "Rent & ledger", Icon: BookOpenCheck },
            ] as const
          ).map(({ page: navPage, href, label, Icon }) => (
            <Link
              aria-current={page === navPage ? "page" : undefined}
              className={`nav-link${page === navPage ? " active" : ""}`}
              href={href}
              key={navPage}
            >
              <Icon size={17} /> {label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <strong>Keep bills clear</strong>
            Record meter readings each month to calculate tenant utility charges.
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Workspace / {activePage.label}</div>
          <div className="topbar-right">
            <RecordSearch records={searchRecords} />
            <span className="today-label">
              <CalendarDays className="mr-2 inline" size={14} />
              {new Intl.DateTimeFormat("en", {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
              }).format(new Date())}
            </span>
            <AccountMenu />
          </div>
        </header>

        <ActionFeedbackNotice />
        <div className="page-content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">{activePage.eyebrow}</p>
              <h1>{activePage.heading}</h1>
              <p className="muted">{activePage.description}</p>
            </div>
            {page === "overview" && (
              <Link className="button" href="/ledger">
                <Plus size={16} /> Add a rent charge
              </Link>
            )}
          </div>
          <SearchPageStatus
            records={pageSearchRecords}
            scope={page === "overview" ? "workspace" : "page"}
          />

          {page === "overview" && (
            <div className="stats-grid">
              <StatCard
                title="Room occupancy"
                value={`${data.stats.occupiedCount} / ${data.stats.roomCount}`}
                foot={`${occupancy}% occupied`}
                icon={<Building2 size={16} />}
              />
              <StatCard
                title="Outstanding balance"
                value={formatMoney(data.stats.openBalance)}
                foot="Across unpaid charges"
                icon={<Wallet size={16} />}
              />
              <StatCard
                title="Due this month"
                value={formatMoney(data.stats.dueThisMonth)}
                foot="Open charges due this month"
                icon={<CircleDollarSign size={16} />}
              />
              <StatCard
                title="Meter reviews"
                value={String(data.stats.reviewCount)}
                foot={
                  data.stats.reviewCount
                    ? "Readings waiting for review"
                    : "No meter issues to review"
                }
                icon={<Gauge size={16} />}
              />
            </div>
          )}

          {(page === "overview" || page === "rooms") && (
            <div className="content-grid">
              {page === "rooms" && (
                <section className="panel" style={{ gridColumn: "1 / -1" }}>
              <div className="panel-header">
                <div>
                  <h2>Room availability</h2>
                  <p className="panel-subtitle">
                    Availability and current occupancy
                  </p>
                </div>
                <Link className="panel-link" href="/tenants">
                  Manage tenants <ArrowUpRight size={13} className="inline" />
                </Link>
              </div>
              {data.rooms.length === 0 ? (
                <div className="empty-state">No rooms added yet.</div>
              ) : (
                <div className="data-table room-table" role="table" aria-label="Rooms">
                  <div className="data-table-head room-row" role="row">
                    <span role="columnheader">Room</span>
                    <span role="columnheader">Tenant</span>
                    <span role="columnheader">Monthly rent</span>
                    <span role="columnheader">Actions</span>
                  </div>
                  <div className="room-list" role="rowgroup">
                  {data.rooms.map((room) => (
                    <SearchableRecord
                      key={room.id}
                      text={searchText("Room", room.id)}
                    >
                      <div className="room-card" data-record-key={room.id}>
                      <div className="room-row" role="row">
                        <div role="cell">
                          <div className="room-name">{room.name}</div>
                        </div>
                        <div className="room-tenant" role="cell">
                          {room.tenant ? (
                            <>
                              <span className="mini-avatar">
                                {initials(room.tenant.name)}
                              </span>
                              <div>
                                <div className="room-tenant-name">
                                  {room.tenant.name}
                                </div>
                                <div className="room-meta">Current tenant</div>
                              </div>
                            </>
                          ) : (
                            <span className="status-pill available">
                              Available
                            </span>
                          )}
                        </div>
                        <div className="room-rent" role="cell">
                          <div className="room-name">
                            {formatMoney(room.monthlyRent)}
                          </div>
                          <div className="room-meta">
                            <span
                              className={`status-pill ${room.tenant ? "occupied" : "available"}`}
                            >
                              {room.tenant ? "Occupied" : "Open"}
                            </span>
                          </div>
                        </div>
                        <details className="room-edit" role="cell">
                          <summary
                            aria-label={`Edit ${room.name}`}
                            className="icon-summary"
                            title={`Edit ${room.name}`}
                          >
                            <Pencil size={15} />
                            <span className="sr-only">Edit room details</span>
                          </summary>
                          <ActionForm action={updateRoom} className="form-grid two">
                          <input
                            type="hidden"
                            name="roomId"
                            value={room.id}
                          />
                          <div className="field">
                            <label htmlFor={`room-name-${room.id}`}>
                              Room number or name
                            </label>
                            <input
                              id={`room-name-${room.id}`}
                              name="name"
                              defaultValue={room.name}
                              required
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`room-rent-${room.id}`}>
                              Monthly rent
                            </label>
                            <input
                              id={`room-rent-${room.id}`}
                              name="monthlyRent"
                              type="number"
                              min="0"
                              step="0.01"
                              defaultValue={room.monthlyRent.toFixed(2)}
                              required
                            />
                          </div>
                          <div className="form-actions">
                            <button className="button small" type="submit">
                              Save room
                            </button>
                          </div>
                          </ActionForm>
                        </details>
                      </div>
                      </div>
                    </SearchableRecord>
                  ))}
                  </div>
                </div>
              )}
              <details className="details-form">
                <summary>
                  <Plus size={15} /> Add a room
                </summary>
                <ActionForm action={createRoom} className="mini-form">
                  <div className="field">
                    <label htmlFor="room-name">Room name or number</label>
                    <input
                      id="room-name"
                      name="name"
                      placeholder="e.g. Room 04"
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="room-rent">Monthly rent</label>
                    <input
                      id="room-rent"
                      name="monthlyRent"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      required
                    />
                  </div>
                  <button className="button small" type="submit">
                    Save room
                  </button>
                </ActionForm>
              </details>
                </section>
              )}

              {page === "overview" && (
                <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>At a glance</h2>
                  <p className="panel-subtitle">This month&apos;s activity</p>
                </div>
                <span className="stat-icon">
                  <ArrowUpRight size={16} />
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-[var(--line)] py-3">
                <span className="muted text-xs">Payments received</span>
                <strong>{formatMoney(data.stats.paidThisMonth)}</strong>
              </div>
              <div className="flex items-center justify-between border-b border-[var(--line)] py-3">
                <span className="muted text-xs">Active tenants</span>
                <strong>{data.stats.tenantCount}</strong>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="muted text-xs">Charges issued this month</span>
                <strong>{currentCharges.length}</strong>
              </div>
              <div className="sidebar-tip mt-3">
                Open the ledger page to generate rent charges and record
                partial or full payments.
              </div>
                </section>
              )}
              {page === "overview" && (
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Quick links</h2>
                      <p className="panel-subtitle">Go to a workspace area</p>
                    </div>
                    <span className="stat-icon">
                      <ArrowUpRight size={16} />
                    </span>
                  </div>
                  <div className="form-actions">
                    <Link className="button secondary small" href="/rooms">
                      Manage rooms
                    </Link>
                    <Link className="button secondary small" href="/tenants">
                      Manage tenants
                    </Link>
                    <Link className="button secondary small" href="/utilities">
                      Record utilities
                    </Link>
                    <Link className="button secondary small" href="/ledger">
                      View ledger
                    </Link>
                  </div>
                </section>
              )}
            </div>
          )}

          {page === "tenants" && (
            <section>
            <div className="content-grid">
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h2>Tenant directory</h2>
                    <p className="panel-subtitle">
                      {data.tenants.length} active{" "}
                      {data.tenants.length === 1 ? "tenant" : "tenants"}
                    </p>
                  </div>
                </div>
                {data.tenants.length === 0 ? (
                  <div className="empty-state">No tenant records yet.</div>
                ) : (
                  <div className="data-table tenant-table" role="table" aria-label="Active tenants">
                    <div className="data-table-head tenant-row" role="row">
                      <span role="columnheader">Tenant</span>
                      <span role="columnheader">Room #</span>
                      <span role="columnheader">Move-in date</span>
                      <span role="columnheader">Rental amount</span>
                      <span role="columnheader">Actions</span>
                    </div>
                    <div className="tenant-list" role="rowgroup">
                    {data.tenants.map((tenant) => (
                      <SearchableRecord
                        key={tenant.id}
                        text={searchText("Tenant", tenant.id)}
                      >
                        <div
                          className="tenant-row"
                          data-record-key={tenant.id}
                          role="row"
                        >
                        <div className="tenant-info" role="cell">
                          <span className="mini-avatar">
                            {initials(tenant.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="room-tenant-name">
                              {tenant.name}
                            </div>
                            <div className="tenant-contact">
                              {tenant.phone}
                              {tenant.email ? ` · ${tenant.email}` : ""}
                            </div>
                          </div>
                        </div>
                        <div role="cell">
                          <span
                            className={`status-pill ${tenant.roomId ? "occupied" : "available"}`}
                          >
                            {tenant.roomName ?? "Unassigned"}
                          </span>
                        </div>
                        <div className="tenant-date" role="cell">
                          {tenant.moveInDate}
                        </div>
                        <div className="tenant-rent" role="cell">
                          {tenantRentAmount(tenant, data.rooms)}
                        </div>
                        <div className="tenant-actions" role="cell">
                          <details className="tenant-edit">
                            <summary
                              aria-label={`Edit ${tenant.name}`}
                              className="icon-summary"
                              title={`Edit ${tenant.name}`}
                            >
                              <Pencil size={15} />
                              <span className="sr-only">Edit details</span>
                            </summary>
                            <ActionForm action={updateTenant} className="form-grid two">
                              <input
                                type="hidden"
                                name="tenantId"
                                value={tenant.id}
                              />
                              <div className="field">
                                <label htmlFor={`tenant-name-${tenant.id}`}>
                                  Full name
                                </label>
                                <input
                                  id={`tenant-name-${tenant.id}`}
                                  name="name"
                                  defaultValue={tenant.name}
                                  required
                                />
                              </div>
                              <div className="field">
                                <label htmlFor={`tenant-phone-${tenant.id}`}>
                                  Phone
                                </label>
                                <input
                                  id={`tenant-phone-${tenant.id}`}
                                  name="phone"
                                  type="tel"
                                  defaultValue={tenant.phone}
                                  required
                                />
                              </div>
                              <div className="field">
                                <label htmlFor={`tenant-email-${tenant.id}`}>
                                  Email
                                </label>
                                <input
                                  id={`tenant-email-${tenant.id}`}
                                  name="email"
                                  type="email"
                                  defaultValue={tenant.email ?? ""}
                                />
                              </div>
                              <div className="field">
                                <label htmlFor={`tenant-move-in-${tenant.id}`}>
                                  Move-in date
                                </label>
                                <input
                                  id={`tenant-move-in-${tenant.id}`}
                                  name="moveInDate"
                                  type="date"
                                  defaultValue={tenant.moveInDate}
                                  required
                                />
                              </div>
                              <button className="button small" type="submit">
                                Save details
                              </button>
                            </ActionForm>
                          </details>
                          <details>
                            <summary className="quiet-button">
                              {tenant.roomId ? "Change room" : "Assign room"}
                            </summary>
                            <ActionForm action={assignTenantRoom}>
                              <input
                                type="hidden"
                                name="tenantId"
                                value={tenant.id}
                              />
                              <div className="field">
                                <label htmlFor={`tenant-room-${tenant.id}`}>
                                  Room
                                </label>
                                <select
                                  id={`tenant-room-${tenant.id}`}
                                  name="roomId"
                                  defaultValue={tenant.roomId ?? ""}
                                  required
                                >
                                  <option value="" disabled>
                                    Select a room
                                  </option>
                                  {data.rooms
                                    .filter(
                                      (room) =>
                                        !room.tenant ||
                                        room.id === tenant.roomId,
                                    )
                                    .map((room) => (
                                      <option key={room.id} value={room.id}>
                                        {room.name} ·{" "}
                                        {formatMoney(room.monthlyRent)}/mo
                                      </option>
                                    ))}
                                </select>
                              </div>
                              <button
                                className="quiet-button"
                                type="submit"
                              >
                                {tenant.roomId ? "Save room" : "Assign"}
                              </button>
                            </ActionForm>
                            {tenant.roomId && (
                              <ActionForm action={moveOutTenant}>
                                <input
                                  type="hidden"
                                  name="tenantId"
                                  value={tenant.id}
                                />
                                <button
                                  className="quiet-button"
                                  type="submit"
                                >
                                  Move out
                                </button>
                              </ActionForm>
                            )}
                          </details>
                          <details>
                            <summary className="quiet-button">Archive</summary>
                            <p className="ledger-subtitle">
                              Removes them from active tenants but preserves
                              their billing history.
                            </p>
                            <ActionForm action={archiveTenant}>
                              <input
                                type="hidden"
                                name="tenantId"
                                value={tenant.id}
                              />
                              <button className="quiet-button" type="submit">
                                Archive tenant
                              </button>
                            </ActionForm>
                          </details>
                        </div>
                        </div>
                      </SearchableRecord>
                    ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h2>Add tenant</h2>
                    <p className="panel-subtitle">
                      Assign an available room or add them unassigned
                    </p>
                  </div>
                  <span className="stat-icon">
                    <Users size={16} />
                  </span>
                </div>
                <ActionForm action={createTenant}>
                  <div className="form-grid two">
                    <div className="field">
                      <label htmlFor="tenant-name">Full name</label>
                      <input
                        id="tenant-name"
                        name="name"
                        placeholder="Tenant name"
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="tenant-phone">Phone</label>
                      <input
                        id="tenant-phone"
                        name="phone"
                        type="tel"
                        placeholder="Contact number"
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="tenant-email">Email (optional)</label>
                      <input
                        id="tenant-email"
                        name="email"
                        type="email"
                        placeholder="name@example.com"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="tenant-movein">Move-in date</label>
                      <input
                        id="tenant-movein"
                        name="moveInDate"
                        type="date"
                        defaultValue={dateToday}
                        required
                      />
                    </div>
                    <div className="field col-span-2">
                      <label htmlFor="tenant-room">Room assignment</label>
                      <select id="tenant-room" name="roomId" defaultValue="">
                        <option value="">Unassigned</option>
                        {data.rooms
                          .filter((room) => !room.tenant)
                          .map((room) => (
                            <option key={room.id} value={room.id}>
                              {room.name} · {formatMoney(room.monthlyRent)}/mo
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                  <div className="form-actions">
                    <button className="button small" type="submit">
                      Add tenant
                    </button>
                  </div>
                </ActionForm>
              </div>
            </div>
            {data.archivedTenants.length > 0 && (
              <div className="panel archived-panel">
                <div className="panel-header">
                  <div>
                    <h2>Archived tenants</h2>
                    <p className="panel-subtitle">
                      Billing history is retained; restore a tenant to make
                      them active again.
                    </p>
                  </div>
                </div>
                <div className="data-table tenant-table" role="table" aria-label="Archived tenants">
                  <div className="data-table-head tenant-row" role="row">
                    <span role="columnheader">Tenant</span>
                    <span role="columnheader">Room #</span>
                    <span role="columnheader">Move-in date</span>
                    <span role="columnheader">Rental amount</span>
                    <span role="columnheader">Actions</span>
                  </div>
                  <div className="tenant-list" role="rowgroup">
                  {data.archivedTenants.map((tenant) => (
                    <SearchableRecord
                      key={tenant.id}
                      text={searchText("Tenant", tenant.id)}
                    >
                      <div
                        className="tenant-row"
                        data-record-key={tenant.id}
                        role="row"
                      >
                      <div className="tenant-info" role="cell">
                        <span className="mini-avatar">
                          {initials(tenant.name)}
                        </span>
                        <div>
                          <div className="room-tenant-name">{tenant.name}</div>
                          <div className="tenant-contact">
                            {tenant.phone}
                            {tenant.email ? ` · ${tenant.email}` : ""}
                          </div>
                        </div>
                      </div>
                      <div role="cell">
                        <span className="status-pill available">
                          {tenant.roomName ?? "Unassigned"}
                        </span>
                      </div>
                      <div className="tenant-date" role="cell">
                        {tenant.moveInDate}
                      </div>
                      <div className="tenant-rent" role="cell">
                        {tenantRentAmount(tenant, data.rooms)}
                      </div>
                      <div className="tenant-actions" role="cell">
                        <ActionForm action={restoreTenant}>
                          <input
                            type="hidden"
                            name="tenantId"
                            value={tenant.id}
                          />
                          <button
                            className="button secondary small"
                            type="submit"
                          >
                            Restore
                          </button>
                        </ActionForm>
                        <details className="delete-confirmation">
                          <summary className="danger-action">Delete</summary>
                          <p>
                            This permanently deletes the tenant and all
                            associated charges and payments.
                          </p>
                          <ActionForm action={deleteArchivedTenant}>
                            <input
                              type="hidden"
                              name="tenantId"
                              value={tenant.id}
                            />
                            <button
                              className="button danger small"
                              type="submit"
                            >
                              Permanently delete
                            </button>
                          </ActionForm>
                        </details>
                      </div>
                      </div>
                    </SearchableRecord>
                  ))}
                  </div>
                </div>
              </div>
            )}
            </section>
          )}

          {page === "utilities" && (
            <section>
            <div className="content-grid">
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h2>Record meter reading</h2>
                    <p className="panel-subtitle">
                      Usage × rate is added to the tenant ledger
                    </p>
                  </div>
                  <span className="flex gap-2">
                    <span className="stat-icon">
                      <Droplets size={16} />
                    </span>
                    <span className="stat-icon">
                      <Zap size={16} />
                    </span>
                  </span>
                </div>
                <UtilityForm
                  rooms={occupiedRooms.map((room) => ({
                    id: room.id,
                    name: room.name,
                    tenant: room.tenant,
                  }))}
                  latestReadings={data.latestReadings}
                />
              </div>

              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h2>Meter readings to review</h2>
                    <p className="panel-subtitle">
                      Reset or inconsistent readings are held before billing
                    </p>
                  </div>
                  <span className="status-pill needs_review">
                    {pendingReviews.length} pending
                  </span>
                </div>
                {pendingReviews.length === 0 ? (
                  <div className="empty-state">
                    No readings need review. New readings below the previous
                    value will appear here.
                  </div>
                ) : (
                  <div className="data-table review-table" role="table" aria-label="Meter readings to review">
                    <div className="data-table-head review-card" role="row">
                      <span role="columnheader">Charge</span>
                      <span role="columnheader">Review details</span>
                      <span role="columnheader">Status</span>
                      <span role="columnheader">Actions</span>
                    </div>
                    <div className="review-list" role="rowgroup">
                    {pendingReviews.map((charge) => (
                    <SearchableRecord
                      key={charge.id}
                      text={searchText("Charge", charge.id)}
                    >
                      <MeterReview charge={charge} />
                    </SearchableRecord>
                  ))
                    }
                    </div>
                  </div>
                )}
              </div>
            </div>
            </section>
          )}

          {page === "ledger" && (
            <section>
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2>Charges</h2>
                  <p className="panel-subtitle">
                    Partial payments are supported; balances update from
                    recorded payments.
                  </p>
                </div>
                <span className="stat-icon">
                  <BookOpenCheck size={16} />
                </span>
              </div>
              {data.charges.length === 0 ? (
                <div className="empty-state">
                  No charges yet. Add a tenant and generate a rent charge to
                  start tracking the ledger.
                </div>
              ) : (
                <div className="data-table ledger-table" role="table" aria-label="Charges">
                  <div className="data-table-head ledger-item" role="row">
                    <span role="columnheader">Charge</span>
                    <span role="columnheader">Period</span>
                    <span role="columnheader">Status</span>
                    <span role="columnheader">Amount</span>
                    <span role="columnheader">Actions</span>
                  </div>
                  <div className="ledger-list" role="rowgroup">
                  {data.charges.map((charge) => (
                    <SearchableRecord
                      key={charge.id}
                      text={`${searchText("Charge", charge.id)} ${charge.payments
                        .map((payment) => searchText("Payment", payment.id))
                        .join(" ")}`}
                    >
                      <ChargeItem charge={charge} today={dateToday} />
                    </SearchableRecord>
                  ))}
                  </div>
                </div>
              )}
              <details className="details-form">
                <summary>
                  <Plus size={15} /> Generate monthly rent charge
                </summary>
                <ActionForm action={createRentCharge} className="form-grid three">
                  <div className="field">
                    <label htmlFor="rent-tenant">Tenant</label>
                    <select id="rent-tenant" name="tenantId" required>
                      <option value="">Choose tenant</option>
                      {activeTenants.map((tenant) => (
                        <option key={tenant.id} value={tenant.id}>
                          {tenant.name} · {tenant.roomName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="rent-period">Billing month</label>
                    <input
                      id="rent-period"
                      name="period"
                      type="month"
                      defaultValue={currentMonth}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="rent-due">Due date</label>
                    <input
                      id="rent-due"
                      name="dueDate"
                      type="date"
                      defaultValue={nextMonthDueDate}
                      required
                    />
                  </div>
                  <div className="form-actions">
                    <button
                      className="button small"
                      disabled={activeTenants.length === 0}
                      type="submit"
                    >
                      Create rent charge
                    </button>
                  </div>
                </ActionForm>
              </details>
            </div>
            </section>
          )}
        </div>
      </main>
    </div>
    </RecordSearchProvider>
  );
}

function StatCard({
  title,
  value,
  foot,
  icon,
}: {
  title: string;
  value: string;
  foot: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        {title}
        <span className="stat-icon">{icon}</span>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-foot">{foot}</div>
    </div>
  );
}
