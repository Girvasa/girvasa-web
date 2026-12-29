"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Receipt,
  Search,
  Eye,
  Calendar,
  Play,
  Upload,
  Sliders,
  Send,
  CreditCard,
  Building,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Download,
  Filter,
  FileText,
  Percent,
  Check,
  ChevronLeft,
  ChevronRight,
  Shield,
  Radio,
  FileDown,
  MessageSquare,
  Gavel,
  Database,
  ArrowRight,
  CheckSquare,
  Square,
} from "lucide-react";
import { AccessDenied } from "@/components/common/AccessDenied";
import { Modal } from "@/components/common/Modal";
import { BillGenerationWizardModal } from "@/components/billing/BillGenerationWizardModal";
import { endpoints } from "@/lib/api/endpoints";
import { usePermission } from "@/lib/rbac/usePermission";
import { useTenant } from "@/lib/tenant/TenantContext";
import { formatCurrency, formatDate } from "@/lib/utils";
import { getBillingCollectionInfo, selectActiveDisplayPeriod } from "@/lib/billing/cycleUtils";
import {
  BillSummaryResponse,
  BillingPeriodResponse,
  BillingRunResponse,
  ChargeHeadResponse,
} from "@/types/billing";

function unwrapList<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === "object") {
    const obj = raw as { data?: unknown; content?: unknown };
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.content)) return obj.content as T[];
  }
  return [];
}

function formatChargeHeadSubtitle(head: ChargeHeadResponse): string {
  switch (head.calculationType) {
    case "PER_SQFT":
      return `${formatCurrency(head.rate ?? 0)} / sq.ft`;
    case "FIXED_AMOUNT":
      return `${formatCurrency(head.rate ?? 0)} flat per unit`;
    case "PER_UNIT":
      return `${formatCurrency(head.rate ?? 0)} per unit`;
    default:
      return formatCurrency(head.rate ?? 0);
  }
}

interface LedgerRow {
  id: string;
  unit: string;
  member: string;
  occupancy: string;
  isRented?: boolean;
  tenantName?: string;
  maint: number;
  sinking: number;
  repair: number;
  parking: number;
  noc: number;
  arrears: number;
  interest?: number;
  netPayable: number;
  dueDate: string;
  payDateSubtitle: string;
  status: "PAID" | "OVERDUE" | "CHQ_CLEARING";
  statusBadge: string;
  periodName?: string;
  channelRef: string;
  receiptNumber?: string;
  isOverdue?: boolean;
}

export default function BillingPage() {
  const { activeSocietyId } = useTenant();
  const { canAccessModule, hasPermission, isPlatformSuperAdmin } = usePermission();
  const canAccessBilling = canAccessModule("billing");
  const canGenerateBills = isPlatformSuperAdmin || hasPermission("billing.create");
  const canWaiveLateFee = isPlatformSuperAdmin || hasPermission("billing.edit");

  const [search, setSearch] = useState("");
  const [wingFilter, setWingFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [channelFilter, setChannelFilter] = useState("all");

  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [selectedBill, setSelectedBill] = useState<LedgerRow | null>(null);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [isCollectModalOpen, setIsCollectModalOpen] = useState(false);
  const [isWizardModalOpen, setIsWizardModalOpen] = useState(false);
  const [collectAmount, setCollectAmount] = useState("");

  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [periods, setPeriods] = useState<BillingPeriodResponse[]>([]);
  const [chargeHeads, setChargeHeads] = useState<ChargeHeadResponse[]>([]);
  const [latestRun, setLatestRun] = useState<BillingRunResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lateFeePercentage, setLateFeePercentage] = useState<number>(10);
  const [lateFeeGraceDays, setLateFeeGraceDays] = useState<number>(0);

  const fetchLiveBills = useCallback(async () => {
    if (!activeSocietyId) return;
    setIsLoading(true);
    setError(null);
    setLedger([]);
    try {
      const [billsRaw, periodsRaw, chargeHeadsRaw, runsRaw] = await Promise.all([
        endpoints.billing.getBills(),
        endpoints.billing.getBillingPeriods().catch(() => []),
        endpoints.billing.getChargeHeads().catch(() => []),
        endpoints.billing.getBillingRuns().catch(() => []),
      ]);

      const data = unwrapList<BillSummaryResponse>(billsRaw);
      const periodList = unwrapList<BillingPeriodResponse>(periodsRaw);
      const headList = unwrapList<ChargeHeadResponse>(chargeHeadsRaw);
      const runList = unwrapList<BillingRunResponse>(runsRaw);

      setPeriods(periodList);
      setChargeHeads(headList);
      setLatestRun(runList[0] ?? null);

      if (data.length > 0) {
        const mapped: LedgerRow[] = data.map((b) => {
          const isPaid = b.status === "PAID";
          const isOverdue = b.status === "OVERDUE" || Boolean(b.overdue);
          const lateFee = b.lateFee ?? 0;
          const total = b.totalAmount || b.subtotal + lateFee + (b.taxAmount || 0);
          const maint = b.subtotal || total;

          return {
            id: b.id,
            unit: b.unitNumber || "A-101",
            member: b.buildingName ? `${b.buildingName} Resident` : "Flat Member",
            occupancy: `${b.buildingName || "Main Tower"} • Allotted`,
            maint,
            sinking: 0,
            repair: 0,
            parking: 0,
            noc: 0,
            arrears: Math.max(0, b.outstandingAmount - lateFee),
            interest: lateFee > 0 ? lateFee : undefined,
            netPayable: total,
            dueDate: b.dueDate ? formatDate(b.dueDate) : "Due Date Pending",
            payDateSubtitle: isPaid
              ? "Paid • No Dues"
              : isOverdue
                ? `${b.daysOverdue ?? 1}d Overdue`
                : "Awaiting Settlement",
            status: isPaid ? "PAID" : isOverdue ? "OVERDUE" : "CHQ_CLEARING",
            statusBadge: b.status,
            periodName: b.billingPeriodName || b.periodName,
            channelRef: b.billNumber || `BILL-${b.id.substring(0, 6)}`,
            receiptNumber: isPaid ? `#REC-${b.billNumber || b.id.substring(0, 4)}` : undefined,
            isOverdue,
          };
        });
        setLedger(mapped);
      } else {
        setLedger([]);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load live billing ledger from API.");
      setLedger([]);
    } finally {
      setIsLoading(false);
    }
  }, [activeSocietyId]);

  useEffect(() => {
    if (canAccessBilling) {
      fetchLiveBills();
    } else {
      setIsLoading(false);
    }
  }, [canAccessBilling, fetchLiveBills]);

  useEffect(() => {
    if (!canAccessBilling || !activeSocietyId) return;
    endpoints.settings
      .listByCategory?.("BILLING")
      ?.then((billingConfigs) => {
        if (!Array.isArray(billingConfigs)) return;
        const cfgMap = new Map(billingConfigs.map((c) => [c.key, c.value]));
        const pct = Number(cfgMap.get("billing.late_fee_percentage"));
        const grace = Number(cfgMap.get("billing.late_fee_grace_days"));
        if (!Number.isNaN(pct)) setLateFeePercentage(pct);
        if (!Number.isNaN(grace)) setLateFeeGraceDays(grace);
      })
      .catch(() => { });
  }, [canAccessBilling, activeSocietyId]);

  if (!canAccessBilling) {
    return (
      <AccessDenied message="You do not have permission to access billing and collection records for this society." />
    );
  }

  const displayPeriod = selectActiveDisplayPeriod(periods);
  const openPeriod =
    displayPeriod?.status === "OPEN"
      ? displayPeriod
      : periods.find((p) => p.status === "OPEN") ?? null;
  const displayCollectionInfo = displayPeriod
    ? getBillingCollectionInfo(displayPeriod)
    : null;
  const activeChargeHeads = chargeHeads.filter((head) => head.status === "ACTIVE");
  const step1Done = Boolean(openPeriod);
  const step2Done = activeChargeHeads.length > 0;
  const step4Done =
    Boolean(latestRun && latestRun.status === "COMPLETED" && latestRun.generatedBills > 0) ||
    (step1Done && ledger.length > 0);
  const step3Done = step1Done && step2Done && step4Done;

  const filteredRows = ledger.filter((row) => {
    if (wingFilter === "wing-a" && !row.unit.startsWith("A")) return false;
    if (wingFilter === "wing-b" && !row.unit.startsWith("B")) return false;
    if (statusFilter === "paid" && row.status !== "PAID") return false;
    if (statusFilter === "unpaid" && row.status === "PAID") return false;
    if (statusFilter === "clearing" && row.status !== "CHQ_CLEARING") return false;
    if (statusFilter === "defaulters" && !row.isOverdue) return false;

    const channelRefLower = (row.channelRef || "").toLowerCase();
    if (channelFilter === "bbps" && !channelRefLower.includes("bbps")) return false;
    if (channelFilter === "upi" && !channelRefLower.includes("upi") && !channelRefLower.includes("qr")) return false;
    if (channelFilter === "cheque" && !channelRefLower.includes("chq") && !channelRefLower.includes("cheque")) return false;
    if (channelFilter === "neft" && !channelRefLower.includes("neft") && !channelRefLower.includes("rtgs")) return false;

    const q = search.trim().toLowerCase();
    if (
      q &&
      !(row.unit || "").toLowerCase().includes(q) &&
      !(row.member || "").toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const toggleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedRowIds(ledger.map((r) => r.id));
    } else {
      setSelectedRowIds([]);
    }
  };

  const toggleRow = (id: string) => {
    setSelectedRowIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleOpenCollect = (row: LedgerRow) => {
    setSelectedBill(row);
    setCollectAmount(row.netPayable.toString());
    setIsCollectModalOpen(true);
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBill) return;
    try {
      await endpoints.payments.createPayment({
        amount: Number(collectAmount),
        paymentMethod: "CASH",
        transactionReference: `CTR-${Date.now()}`,
        unitId: selectedBill.id,
      });
      await fetchLiveBills();
      alert(`Payment of ₹${collectAmount} recorded successfully on server!`);
    } catch (err: any) {
      alert(`Failed to record payment: ${err?.detail || err?.message || "Payment submission failed."}`);
    } finally {
      setIsCollectModalOpen(false);
    }
  };

  return (
    <div className="flex flex-col w-full space-y-6">
      {/* 1. Top Action & Title Header (Stitch Design) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col">
          <div className="flex items-center gap-2 mb-1 text-slate-400 text-xs font-semibold uppercase tracking-wider">
            <span>Statutory Financial Ledger</span>
            <span className="h-1 w-1 rounded-full bg-slate-300"></span>
            <span className="text-[#006a61] font-bold">Maharashtra Co-op Societies (MCS) Compliant</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#070235]">
            Maintenance Billing &amp; Collection Register
          </h1>
          <p className="text-xs text-slate-500 max-w-3xl mt-1">
            Configure statutory formulas, review unit-wise calculations, generate verified monthly invoices, and orchestrate automated statutory fund splits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/settings"
            className="h-10 px-3.5 bg-white text-slate-800 hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold shadow-sm transition-colors flex items-center gap-1.5"
          >
            <Sliders className="w-4 h-4 text-slate-500" />
            <span>Billing Settings &amp; Formulae</span>
          </Link>
          {canGenerateBills && (
            <button
              type="button"
              onClick={() => setIsWizardModalOpen(true)}
              className="h-10 px-4 bg-[#070235] text-white hover:bg-[#1e1b4b] rounded-xl text-xs font-semibold shadow-md transition-all flex items-center gap-1.5"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>+ Run Bill Generation Wizard</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Financial KPI Metric Strip with Micro Visualizations (5 Cards with Colored Top Bar) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Total Billed */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 flex flex-col justify-between relative overflow-hidden">
          <div className="h-1 w-full bg-[#070235] absolute top-0 left-0"></div>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Total Billed (Cycle)</span>
            <Receipt className="w-4 h-4 text-[#070235]" />
          </div>
          <div className="flex flex-col">
            <div className="text-xl font-bold text-slate-900 tabular-nums">
              {formatCurrency(ledger.reduce((acc, r) => acc + r.netPayable, 0))}
            </div>
            <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-500">
              <span>{ledger.length} units billed across registered wings</span>
            </div>
          </div>
          <div className="mt-3 pt-2 bg-[#f2f3ff] rounded-lg p-2 flex items-center justify-between text-xs">
            <span className="text-slate-500">Base Rate:</span>
            <span className="text-slate-900 font-bold">₹2.50 / sq.ft</span>
          </div>
        </div>

        {/* Card 2: Realized Collection */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 flex flex-col justify-between relative overflow-hidden">
          <div className="h-1 w-full bg-[#006a61] absolute top-0 left-0"></div>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Realized Collection</span>
            <CheckCircle2 className="w-4 h-4 text-[#006a61]" />
          </div>
          <div className="flex flex-col">
            <div className="text-xl font-bold text-[#006a61] tabular-nums">
              {formatCurrency(ledger.filter((r) => r.status === "PAID").reduce((acc, r) => acc + r.netPayable, 0))}
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="px-1.5 py-0.5 rounded bg-[#86f2e4]/30 text-[#006f66] text-xs font-bold">
                {ledger.length > 0
                  ? Math.round(
                    (ledger.filter((r) => r.status === "PAID").reduce((acc, r) => acc + r.netPayable, 0) /
                      Math.max(1, ledger.reduce((acc, r) => acc + r.netPayable, 0))) *
                    1000
                  ) / 10
                  : 0}
                %
              </span>
              <span className="text-xs text-slate-500">
                {ledger.filter((r) => r.status === "PAID").length} Units Cleared
              </span>
            </div>
          </div>
          <div className="mt-3 w-full bg-[#e2e7ff] rounded-full h-2 overflow-hidden">
            <div
              className="bg-[#006a61] h-2 rounded-full"
              style={{
                width: `${ledger.length > 0
                  ? Math.min(
                    100,
                    Math.round(
                      (ledger.filter((r) => r.status === "PAID").reduce((acc, r) => acc + r.netPayable, 0) /
                        Math.max(1, ledger.reduce((acc, r) => acc + r.netPayable, 0))) *
                      100
                    )
                  )
                  : 0
                  }%`,
              }}
            ></div>
          </div>
        </div>

        {/* Card 3: Outstanding / Arrears */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 flex flex-col justify-between relative overflow-hidden">
          <div className="h-1 w-full bg-[#ba1a1a] absolute top-0 left-0"></div>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Outstanding / Arrears</span>
            <AlertTriangle className="w-4 h-4 text-[#ba1a1a]" />
          </div>
          <div className="flex flex-col">
            <div className="text-xl font-bold text-[#ba1a1a] tabular-nums">
              {formatCurrency(ledger.filter((r) => r.status !== "PAID").reduce((acc, r) => acc + r.netPayable, 0))}
            </div>
            <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-500">
              <span>{ledger.filter((r) => r.status !== "PAID").length} Flats Unpaid</span>
            </div>
          </div>
          <div className="mt-3 pt-2 bg-[#ffdad6]/40 rounded-lg p-2 flex items-center justify-between text-xs text-[#93000a]">
            <span>Defaulters:</span>
            <span className="font-bold">{ledger.filter((r) => r.isOverdue).length} Units</span>
          </div>
        </div>

        {/* Card 4: Penalties Levied */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 flex flex-col justify-between relative overflow-hidden">
          <div className="h-1 w-full bg-[#070235] absolute top-0 left-0"></div>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Auto-Penalties Levied</span>
            <Percent className="w-4 h-4 text-[#070235]" />
          </div>
          <div className="flex flex-col">
            <div className="text-xl font-bold text-slate-900 tabular-nums">
              {formatCurrency(ledger.reduce((acc, r) => acc + (r.interest || 0), 0))}
            </div>
            <div className="flex items-center gap-1 mt-1 text-xs text-slate-500">
              <span>{lateFeePercentage.toFixed(2)}% Overdue Policy</span>
            </div>
          </div>
          <div className="mt-3 pt-2 bg-[#f2f3ff] rounded-lg p-2 flex items-center justify-between text-xs">
            <span className="text-slate-500">Grace Window:</span>
            <span className="text-slate-900 font-bold">{lateFeeGraceDays} day(s)</span>
          </div>
        </div>

        {/* Card 5: Statutory Bank Splits */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 flex flex-col justify-between relative overflow-hidden">
          <div className="h-1 w-full bg-[#5b598c] absolute top-0 left-0"></div>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Statutory Bank Splits</span>
            <Building className="w-4 h-4 text-[#5b598c]" />
          </div>
          <div className="flex flex-col gap-0.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Sinking Fund:</span>
              <span className="font-bold text-slate-900">
                {formatCurrency(ledger.reduce((acc, r) => acc + (r.sinking || 0), 0))}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Repair Fund:</span>
              <span className="font-bold text-slate-900">
                {formatCurrency(ledger.reduce((acc, r) => acc + (r.repair || 0), 0))}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Society Current:</span>
              <span className="font-bold text-slate-900">
                {formatCurrency(ledger.filter((r) => r.status === "PAID").reduce((acc, r) => acc + r.netPayable, 0))}
              </span>
            </div>
          </div>
          <div className="mt-2 text-right text-[11px] text-[#006a61] font-bold">
            Audited via Cooperative Bank
          </div>
        </div>
      </div>

      {/* 3. Stepped Bill Generation Preview Engine / Control Panel Banner (Live State) */}
      <div
        id="wizard-banner"
        className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6 flex flex-col gap-4 relative overflow-hidden"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-[#eaedff] flex items-center justify-center text-[#070235] shrink-0">
              <Receipt className="w-6 h-6" />
            </div>
            <div className="flex flex-col">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold text-[#070235]">
                  {displayCollectionInfo
                    ? displayCollectionInfo.cycleHeadline
                    : "No Active Billing Cycle"}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-lg text-xs font-semibold ${displayPeriod?.status === "OPEN"
                    ? "bg-[#86f2e4]/30 text-[#006f66]"
                    : displayPeriod
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-100 text-slate-600"
                    }`}
                >
                  {displayPeriod ? displayPeriod.status : "SETUP REQUIRED"}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {displayPeriod
                  ? `Service Period: ${formatDate(displayPeriod.periodStart)} – ${formatDate(
                    displayPeriod.periodEnd
                  )} • Due Date: ${formatDate(displayPeriod.dueDate)}`
                  : "Create and open a billing period in the wizard to preview unit charges and generate society bills."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-xs text-[#006a61] font-semibold flex items-center gap-1 bg-[#86f2e4]/30 px-3 py-1.5 rounded-xl">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {latestRun
                ? `${latestRun.generatedBills} Bills Generated • ${latestRun.failedUnits} Failed (${formatCurrency(
                  latestRun.totalAmount
                )})`
                : ledger.length > 0
                  ? `${ledger.length} Bills Loaded • ${activeChargeHeads.length} Active Charge Heads`
                  : `${activeChargeHeads.length} Active Charge Heads Configured`}
            </span>
          </div>
        </div>

        {/* Active Charge Heads Breakdown */}
        {activeChargeHeads.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-[#f2f3ff] p-4 rounded-xl text-xs">
            {activeChargeHeads.slice(0, 4).map((head) => (
              <div key={head.id} className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#070235] shrink-0 mt-0.5" />
                <div className="flex flex-col">
                  <span className="font-bold text-slate-900">{head.name}</span>
                  <span className="text-slate-500">{formatChargeHeadSubtitle(head)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 px-4 py-3 rounded-xl text-xs text-amber-800">
            <span>
              No active charge heads found for this society. Configure charge heads before running batch billing.
            </span>
            <Link href="/settings" className="font-bold underline hover:text-amber-950">
              Configure in Settings
            </Link>
          </div>
        )}

        {/* Stepped Wizard Visual Ribbon */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 w-full lg:flex-1">
            {/* Step 1 */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div
                className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold ${step1Done
                  ? "bg-[#006a61] text-white"
                  : "bg-[#070235] text-white"
                  }`}
              >
                {step1Done ? "✓" : "1"}
              </div>
              <span
                className={`text-xs font-semibold ${step1Done ? "text-slate-900" : "text-[#070235] font-bold"
                  }`}
              >
                1. Billing Period
              </span>
            </div>
            <div className={`hidden sm:block flex-1 h-0.5 ${step1Done ? "bg-[#006a61]" : "bg-slate-200"}`} />

            {/* Step 2 */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div
                className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold ${step2Done
                  ? "bg-[#006a61] text-white"
                  : step1Done
                    ? "bg-[#070235] text-white"
                    : "bg-slate-200 text-slate-500"
                  }`}
              >
                {step2Done ? "✓" : "2"}
              </div>
              <span
                className={`text-xs font-semibold ${step2Done
                  ? "text-slate-900"
                  : step1Done
                    ? "text-[#070235] font-bold"
                    : "text-slate-400"
                  }`}
              >
                2. Charge Heads &amp; Rates
              </span>
            </div>
            <div className={`hidden sm:block flex-1 h-0.5 ${step2Done ? "bg-[#006a61]" : "bg-slate-200"}`} />

            {/* Step 3 */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div
                className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold ${step3Done
                  ? "bg-[#006a61] text-white"
                  : step1Done && step2Done
                    ? "bg-[#070235] text-white"
                    : "bg-slate-200 text-slate-500"
                  }`}
              >
                {step3Done ? "✓" : "3"}
              </div>
              <span
                className={`text-xs font-semibold ${step3Done
                  ? "text-slate-900"
                  : step1Done && step2Done
                    ? "text-[#070235] font-bold"
                    : "text-slate-400"
                  }`}
              >
                3. Calculation Preview
              </span>
            </div>
            <div className={`hidden sm:block flex-1 h-0.5 ${step4Done ? "bg-[#006a61]" : "bg-slate-200"}`} />

            {/* Step 4 */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div
                className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold ${step4Done
                  ? "bg-[#006a61] text-white"
                  : "bg-slate-200 text-slate-500"
                  }`}
              >
                {step4Done ? "✓" : "4"}
              </div>
              <span className={`text-xs ${step4Done ? "text-slate-900 font-semibold" : "text-slate-400"}`}>
                4. Batch Generation
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full lg:w-auto justify-end mt-1 lg:mt-0">
            {canGenerateBills && (
              <button
                type="button"
                onClick={() => setIsWizardModalOpen(true)}
                className="h-9 px-3.5 bg-[#070235] text-white hover:bg-[#1e1b4b] rounded-xl text-xs font-semibold shadow-sm transition-colors flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Open Wizard</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4. Main Register & Advanced Ledger Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 flex flex-col overflow-hidden">
        {/* Filter Toolbar */}
        <div className="p-4 flex flex-col lg:flex-row items-center justify-between gap-3 bg-white border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            {/* Text Search */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search flat, resident, phone..."
                className="w-full h-9 pl-9 pr-3 bg-[#f2f3ff] rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-1 focus:ring-[#070235]"
              />
            </div>
            {/* Wing Filter */}
            <select
              value={wingFilter}
              onChange={(e) => setWingFilter(e.target.value)}
              className="h-9 px-3 bg-[#f2f3ff] rounded-xl text-xs text-slate-800 font-semibold focus:outline-none cursor-pointer"
            >
              <option value="all">Wings: All (A &amp; B)</option>
              <option value="wing-a">Wing A (82 Units)</option>
              <option value="wing-b">Wing B (82 Units)</option>
            </select>
            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 bg-[#f2f3ff] rounded-xl text-xs text-slate-800 font-semibold focus:outline-none cursor-pointer"
            >
              <option value="all">Billing Status: All Statuses</option>
              <option value="paid">Paid (148)</option>
              <option value="unpaid">Unpaid / Due (16)</option>
              <option value="clearing">In Cheque Clearing (2)</option>
              <option value="defaulters">Defaulters (&gt;60 Days)</option>
            </select>
            {/* Channel Filter */}
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="h-9 px-3 bg-[#f2f3ff] rounded-xl text-xs text-slate-800 font-semibold focus:outline-none cursor-pointer"
            >
              <option value="all">Channel: All Gateway / BBPS</option>
              <option value="bbps">BBPS Connected</option>
              <option value="upi">UPI / QR Manual</option>
              <option value="cheque">Physical Cheque</option>
              <option value="neft">NEFT / RTGS Direct</option>
            </select>
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto justify-end">
            <button
              type="button"
              onClick={() => {
                if (filteredRows.length === 0) return;
                const header = "Unit,Member,Due Date,Bill Ref,Net Payable,Status,Receipt\n";
                const csvContent = filteredRows
                  .map(
                    (r) =>
                      `"${r.unit}","${r.member.replace(/"/g, '""')}","${r.dueDate}","${r.id}","${r.netPayable}","${r.status}","${r.receiptNumber || ""}"`
                  )
                  .join("\n");
                const blob = new Blob([header + csvContent], { type: "text/csv;charset=utf-8;" });
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.setAttribute("href", url);
                link.setAttribute("download", `billing_register_${new Date().toISOString().split("T")[0]}.csv`);
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
              }}
              className="h-9 px-3 bg-[#eaedff] hover:bg-[#dae2fd] text-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Advanced Ledger Table */}
        {isLoading ? (
          <div className="p-16 text-center text-slate-500 flex flex-col items-center justify-center">
            <div className="w-8 h-8 border-4 border-[#070235] border-t-transparent rounded-full animate-spin mb-3" />
            <span className="font-semibold text-slate-800 text-sm">Loading Billing Ledger...</span>
            <span className="text-xs text-slate-400 mt-1">Connecting to live billing endpoint</span>
          </div>
        ) : error ? (
          <div className="p-10 text-center text-red-600 bg-red-50/80 rounded-xl m-4 flex flex-col items-center justify-center gap-2">
            <AlertTriangle className="w-8 h-8 text-red-500" />
            <span className="font-semibold text-sm">{error}</span>
            <button
              type="button"
              onClick={() => fetchLiveBills()}
              className="mt-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              Retry API Request
            </button>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-16 text-center text-slate-500 flex flex-col items-center justify-center">
            <Receipt className="w-12 h-12 text-slate-300 mb-3" />
            <span className="font-bold text-slate-800 text-base">No Bills In Active Cycle</span>
            <p className="text-slate-400 text-xs mt-1 max-w-sm">
              {search || wingFilter !== "all" || statusFilter !== "all"
                ? "No billing records match the active filter criteria."
                : canGenerateBills
                  ? "No maintenance assessments have been issued for this cycle yet. Use '+ Run Bill Generation Wizard' above to generate bills."
                  : "No maintenance assessments have been issued for this cycle yet."}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#f2f3ff] text-slate-600 font-semibold h-10 select-none">
                    <th className="px-4 w-12 text-center">
                      <input
                        type="checkbox"
                        onChange={toggleSelectAll}
                        checked={ledger.length > 0 && selectedRowIds.length === ledger.length}
                        className="h-4 w-4 rounded accent-[#070235] cursor-pointer"
                      />
                    </th>
                    <th className="px-4 min-w-[200px]">Flat No. &amp; Member</th>
                    <th className="px-4 min-w-[280px]">Charge Breakdown (₹)</th>
                    <th className="px-4 text-right min-w-[120px]">Arrears / Due</th>
                    <th className="px-4 text-right min-w-[130px]">Net Payable</th>
                    <th className="px-4 min-w-[110px]">Due Date</th>
                    <th className="px-4 min-w-[170px]">Payment Status</th>
                    <th className="px-4 text-right min-w-[190px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((row) => (
                    <tr
                      key={row.id}
                      className={`h-16 hover:bg-[#f2f3ff]/60 transition-colors ${row.isOverdue ? "bg-[#ffdad6]/20 hover:bg-[#ffdad6]/30" : ""
                        }`}
                    >
                      <td className="px-4 text-center">
                        <input
                          type="checkbox"
                          checked={selectedRowIds.includes(row.id)}
                          onChange={() => toggleRow(row.id)}
                          className="h-4 w-4 rounded accent-[#070235] cursor-pointer"
                        />
                      </td>
                      <td className="px-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`h-9 w-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${row.isOverdue
                              ? "bg-[#ffdad6] text-[#93000a]"
                              : "bg-[#eaedff] text-[#070235]"
                              }`}
                          >
                            {row.unit}
                          </div>
                          <div className="flex flex-col">
                            <div className="flex items-center gap-1">
                              <span className="font-bold text-slate-900">{row.member}</span>
                              {row.isRented && (
                                <span className="px-1.5 py-0.2 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                                  Rented
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500">{row.occupancy}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500">
                              Maint: <strong className="text-slate-900 font-semibold">₹{row.maint}</strong>
                            </span>
                            <span className="text-slate-300">|</span>
                            <span className="text-slate-500">
                              Sink: <strong className="text-slate-900 font-semibold">₹{row.sinking}</strong>
                            </span>
                            <span className="text-slate-300">|</span>
                            <span className="text-slate-500">
                              Rep: <strong className="text-slate-900 font-semibold">₹{row.repair}</strong>
                            </span>
                          </div>
                          <div className="text-slate-500 text-[11px]">
                            Park: ₹{row.parking} • NOC: ₹{row.noc}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 text-right tabular-nums">
                        {row.arrears > 0 || (row.interest ?? 0) > 0 ? (
                          <div className="flex flex-col items-end">
                            <span className="font-bold text-[#ba1a1a]">₹{row.arrears.toLocaleString()}</span>
                            {(row.interest ?? 0) > 0 && (
                              <span className="text-[10px] font-semibold text-[#ba1a1a]">
                                + Late Fee ₹{(row.interest ?? 0).toLocaleString()}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#006a61] font-semibold">₹0.00</span>
                        )}
                      </td>
                      <td className="px-4 text-right tabular-nums">
                        <span
                          className={`font-bold text-sm ${row.isOverdue ? "text-[#ba1a1a]" : "text-slate-900"
                            }`}
                        >
                          ₹{row.netPayable.toLocaleString()}
                        </span>
                      </td>
                      <td className="px-4">
                        <div className="flex flex-col">
                          <span className={row.isOverdue ? "text-[#ba1a1a] font-semibold" : "text-slate-900"}>
                            {row.dueDate}
                          </span>
                          <span
                            className={`text-[11px] ${row.isOverdue ? "text-[#ba1a1a] font-semibold" : "text-[#006a61]"
                              }`}
                          >
                            {row.payDateSubtitle}
                          </span>
                        </div>
                      </td>
                      <td className="px-4">
                        <div className="flex flex-col gap-0.5 items-start">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${row.status === "PAID"
                              ? "bg-[#86f2e4]/30 text-[#006f66]"
                              : row.status === "OVERDUE"
                                ? "bg-[#ffdad6] text-[#93000a]"
                                : "bg-[#e2e7ff] text-slate-800"
                              }`}
                          >
                            {row.status === "PAID" && <Check className="w-3 h-3" />}
                            {row.status === "OVERDUE" && <AlertTriangle className="w-3 h-3" />}
                            {row.statusBadge}
                          </span>
                          <span className="text-[11px] text-slate-400">{row.channelRef}</span>
                        </div>
                      </td>
                      <td className="px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Row actions */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBill(row);
                              setIsBillModalOpen(true);
                            }}
                            title="Inspect Invoice Dossier"
                            aria-label="Inspect Invoice Dossier"
                            className="h-8 px-2.5 bg-[#f2f3ff] hover:bg-[#eaedff] text-[#070235] rounded-lg font-semibold flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Invoice</span>
                          </button>
                          {row.receiptNumber && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedBill(row);
                                setIsBillModalOpen(true);
                              }}
                              className="h-8 px-2.5 bg-[#f2f3ff] hover:bg-[#eaedff] text-[#006a61] rounded-lg font-semibold flex items-center gap-1"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              <span>{row.receiptNumber}</span>
                            </button>
                          )}
                          {row.isOverdue && (
                            <button
                              type="button"
                              onClick={() => handleOpenCollect(row)}
                              className="h-8 px-2.5 bg-[#070235] text-white hover:bg-[#1e1b4b] rounded-lg font-semibold flex items-center gap-1"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Pay</span>
                            </button>
                          )}
                          {canWaiveLateFee && (row.interest ?? 0) > 0 && row.status !== "PAID" && (
                            <button
                              type="button"
                              onClick={async () => {
                                const reason = window.prompt(
                                  `Waive late fee of ₹${row.interest} on Unit ${row.unit}? Enter reason:`,
                                  "Approved goodwill waiver"
                                );
                                if (!reason || !reason.trim()) return;
                                try {
                                  await endpoints.billing.waiveLateFee(row.id, reason.trim());
                                  await fetchLiveBills();
                                } catch (err: any) {
                                  alert(err?.detail || err?.message || "Failed to waive late fee.");
                                }
                              }}
                              className="h-8 px-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg font-semibold"
                            >
                              Waive Fee
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Batch Actions Tray & Selection Bar */}
            <div className="p-4 bg-[#f2f3ff] flex flex-col md:flex-row items-center justify-between gap-3 text-xs border-t border-slate-200">
              <div className="flex flex-wrap items-center gap-2 sm:gap-4 w-full md:w-auto">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#ba1a1a] animate-pulse shrink-0"></span>
                  <span className="font-bold text-slate-900">
                    {selectedRowIds.length} Overdue Units Selected
                  </span>
                  <span className="text-slate-500">(Total Default: ₹1,60,000)</span>
                </div>
                <div className="hidden sm:flex items-center gap-2">
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 shrink-0 w-full md:w-auto text-slate-500">
                <span>Showing 1 to {filteredRows.length} of {ledger.length} records</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled
                    className="h-8 w-8 rounded-lg bg-slate-200 text-slate-400 flex items-center justify-center cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button type="button" className="h-8 w-8 rounded-lg bg-[#070235] text-white font-bold flex items-center justify-center">
                    1
                  </button>
                  <button
                    type="button"
                    className="h-8 w-8 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* 5. Supplementary Insights: Statutory Fund Compliance & Audit Split Strip (3 Cards) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Box 1: Sinking Fund Statutory Ratio */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#006a61] shrink-0" />
              <span className="font-bold text-slate-900 text-sm">Bye-law 13(c) Fund Allocation</span>
            </div>
            <span className="px-2 py-0.5 rounded-lg bg-[#86f2e4]/30 text-[#006f66] text-xs font-semibold">
              100% Segregated
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            All incoming maintenance credits automatically bifurcate ₹238–₹525 directly into Saraswat Bank FD Account #...9041 without passing through operational pools.
          </p>
          <div className="mt-4 pt-3 bg-[#f2f3ff] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600">Target Reserve by March 2027:</span>
            <span className="font-bold text-[#070235] text-sm">₹30,00,000</span>
          </div>
        </div>

        {/* Box 2: BBPS Auto-Reconciliation Heartbeat */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio className="w-5 h-5 text-[#070235] shrink-0" />
              <span className="font-bold text-slate-900 text-sm">Bharat BillPay (BBPS) Engine</span>
            </div>
            <span className="flex items-center gap-1 text-xs text-[#006a61] font-bold">
              <span className="h-2 w-2 rounded-full bg-[#006a61] animate-pulse"></span>
              Sync Live
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            Resident bills are discoverable on Google Pay, PhonePe, CRED, and BHIM via Biller ID:{" "}
            <span className="font-mono text-slate-900 font-bold">GIRVASA_SGV_CHS</span>. Zero manual ledger entry required.
          </p>
          <div className="mt-4 pt-3 bg-[#f2f3ff] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600">Instant Settlement T+0:</span>
            <span className="text-[#006a61] font-bold">Active via NPCI</span>
          </div>
        </div>

        {/* Box 3: Automated Interest & Late Fee Policy */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-slate-400 shrink-0" />
              <span className="font-bold text-slate-900 text-sm">Defaulter Escalation Matrix</span>
            </div>
            <span className="px-2 py-0.5 rounded-lg bg-[#eaedff] text-slate-700 text-xs font-semibold">
              Day 22 Trigger
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            Unsettled units beyond 21 Nov grace period receive WhatsApp intimation at 10:00 AM daily. On Day 45, automated legal demand note under Section 101 is compiled.
          </p>
          <div className="mt-4 pt-3 bg-[#f2f3ff] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600">Next Penalty Run:</span>
            <span className="text-[#ba1a1a] font-bold">22 Nov 2026, 00:01 AM</span>
          </div>
        </div>
      </div>

      {/* 6. Invoice Details Modal */}
      <Modal
        isOpen={isBillModalOpen}
        onClose={() => setIsBillModalOpen(false)}
        title={`Maintenance Invoice — Unit ${selectedBill?.unit}`}
        maxWidth="lg"
      >
        {selectedBill && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#f2f3ff] rounded-2xl">
              <div>
                <span className="text-[11px] text-slate-400 uppercase font-semibold">Billed Resident</span>
                <div className="text-base font-bold text-slate-900">{selectedBill.member}</div>
                <div className="text-slate-500">{selectedBill.occupancy}</div>
              </div>
              <div className="sm:text-right">
                <span className="text-[11px] text-slate-400 uppercase font-semibold">Cycle</span>
                <div className="text-sm font-bold text-[#070235]">
                  {(() => {
                    const matchedPeriod = periods.find(
                      (p) => p.name === selectedBill.periodName
                    );
                    if (matchedPeriod) {
                      return getBillingCollectionInfo(matchedPeriod).shortLabel;
                    }
                    return (
                      selectedBill.periodName ||
                      displayCollectionInfo?.shortLabel ||
                      "Current Cycle"
                    );
                  })()}
                </div>
                <div className="text-slate-500">Due: {selectedBill.dueDate}</div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-[#f2f3ff] text-slate-600 font-semibold">
                  <tr>
                    <th className="p-3">Head of Account (MCS Schedule)</th>
                    <th className="p-3 text-right">Calculation Basis</th>
                    <th className="p-3 text-right">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="p-3 font-medium text-slate-900">Base Maintenance &amp; Housekeeping</td>
                    <td className="p-3 text-right text-slate-500">Built-up carpet area @ ₹2.50/sqft</td>
                    <td className="p-3 text-right font-bold text-slate-900">₹{selectedBill.maint}</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-900">Statutory Sinking Fund (MCS Sec 67)</td>
                    <td className="p-3 text-right text-slate-500">0.25% cost valuation</td>
                    <td className="p-3 text-right font-bold text-slate-900">₹{selectedBill.sinking}</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-900">Major Repair &amp; Painting Reserve</td>
                    <td className="p-3 text-right text-slate-500">0.75% mandatory reserve</td>
                    <td className="p-3 text-right font-bold text-slate-900">₹{selectedBill.repair}</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-900">Parking Slot Fixed Levy</td>
                    <td className="p-3 text-right text-slate-500">RFID Tagged Stilt Bay</td>
                    <td className="p-3 text-right font-bold text-slate-900">₹{selectedBill.parking}</td>
                  </tr>
                  {selectedBill.noc > 0 && (
                    <tr>
                      <td className="p-3 font-medium text-slate-900">Non-Occupancy Charges (NOC)</td>
                      <td className="p-3 text-right text-slate-500">10% on Service Charge (Tenanted)</td>
                      <td className="p-3 text-right font-bold text-slate-900">₹{selectedBill.noc}</td>
                    </tr>
                  )}
                  {selectedBill.arrears > 0 && (
                    <tr className="bg-[#ffdad6]/20">
                      <td className="p-3 font-bold text-[#ba1a1a]">Previous Cycle Arrears &amp; Interest</td>
                      <td className="p-3 text-right text-[#ba1a1a]">21% compound per annum</td>
                      <td className="p-3 text-right font-bold text-[#ba1a1a]">
                        ₹{(selectedBill.arrears + (selectedBill.interest || 0)).toLocaleString()}
                      </td>
                    </tr>
                  )}
                  <tr className="bg-[#f2f3ff] font-bold text-slate-900">
                    <td className="p-3">Total Net Payable</td>
                    <td className="p-3 text-right text-slate-500">BBPS Integrated</td>
                    <td className="p-3 text-right text-base text-[#070235]">
                      ₹{selectedBill.netPayable.toLocaleString()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
              >
                Print PDF
              </button>
              <button
                type="button"
                onClick={() => setIsBillModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#070235] text-white font-bold hover:bg-[#1e1b4b]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* 7. Record Payment Modal */}
      <Modal
        isOpen={isCollectModalOpen}
        onClose={() => setIsCollectModalOpen(false)}
        title={`Record Payment — Unit ${selectedBill?.unit}`}
        maxWidth="sm"
      >
        <form onSubmit={handleCollectSubmit} className="space-y-4 text-xs">
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
            <span>Zero-Fee Direct UPI QR &amp; Bank Settlement to Society Account</span>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Member Name
            </label>
            <input
              type="text"
              readOnly
              value={selectedBill?.member || ""}
              className="w-full h-10 px-3 bg-slate-100 rounded-xl text-slate-700 font-semibold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Payment Amount (₹)
            </label>
            <input
              type="number"
              required
              value={collectAmount}
              onChange={(e) => setCollectAmount(e.target.value)}
              className="w-full h-10 px-3 bg-[#f2f3ff] rounded-xl text-slate-900 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-[#070235]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Payment Mode
            </label>
            <select className="w-full h-10 px-3 bg-[#f2f3ff] rounded-xl text-slate-900 font-semibold focus:outline-none">
              <option>UPI / QR Scan (Direct Credit)</option>
              <option>NEFT / RTGS Transfer</option>
              <option>Cheque (Subject to Realization)</option>
              <option>Cash Receipt at Office</option>
            </select>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsCollectModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#070235] text-white font-bold hover:bg-[#1e1b4b]"
            >
              Confirm Collection
            </button>
          </div>
        </form>
      </Modal>

      <BillGenerationWizardModal
        isOpen={isWizardModalOpen}
        onClose={() => setIsWizardModalOpen(false)}
        onBillsGenerated={async (run) => {
          await fetchLiveBills();
          setLatestRun(run);
        }}
      />
    </div>
  );
}
