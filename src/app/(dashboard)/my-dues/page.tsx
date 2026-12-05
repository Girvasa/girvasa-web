"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Eye,
  FileText,
  Landmark,
  Loader2,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react";
import { AccessDenied } from "@/components/common/AccessDenied";
import { Modal } from "@/components/common/Modal";
import { endpoints } from "@/lib/api/endpoints";
import { getBillingCollectionInfo } from "@/lib/billing/cycleUtils";
import { usePermission } from "@/lib/rbac/usePermission";
import { useTenant } from "@/lib/tenant/TenantContext";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  BillingPeriodResponse,
  MyAccountInvoice,
  MyBillingAccountResponse,
} from "@/types/billing";
import { PaymentOrderResult, PaymentSummaryResponse } from "@/types/payment";

function unwrapList<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === "object") {
    const obj = raw as { data?: unknown; content?: unknown };
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.content)) return obj.content as T[];
  }
  return [];
}

function unwrapObject<T>(raw: unknown): T | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as { data?: unknown };
  if (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)) {
    return obj.data as T;
  }
  return raw as T;
}

export default function MyDuesPage() {
  const { activeSocietyId, currentSociety } = useTenant();
  const { canAccessModule, roles, isAccountant, isSocietyAdmin } = usePermission();
  const canAccessMyDues = canAccessModule("my_dues");
  const canManageResidents = canAccessModule("residents");

  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [account, setAccount] = useState<MyBillingAccountResponse | null>(null);
  const [periods, setPeriods] = useState<BillingPeriodResponse[]>([]);
  const [ownPayments, setOwnPayments] = useState<PaymentSummaryResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Invoice detail modal
  const [selectedInvoice, setSelectedInvoice] = useState<MyAccountInvoice | null>(null);

  // Zero-fee Direct UPI / Bank payment modal
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"UPI" | "BANK_TRANSFER">("UPI");
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [activeOrder, setActiveOrder] = useState<PaymentOrderResult | null>(null);
  const [utrNumber, setUtrNumber] = useState("");
  const [utrNotes, setUtrNotes] = useState("");
  const [isSubmittingUtr, setIsSubmittingUtr] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [paySuccessMessage, setPaySuccessMessage] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const fetchMyDues = useCallback(async () => {
    if (!activeSocietyId) return;
    setIsLoading(true);
    setError(null);
    try {
      const [rawAccount, rawPeriods, rawPayments] = await Promise.all([
        endpoints.billing.getMyAccount(selectedUnitId || undefined),
        endpoints.billing.getBillingPeriods().catch(() => []),
        endpoints.payments.getPayments({ ownOnly: true }).catch(() => []),
      ]);

      const resolvedAccount = unwrapObject<MyBillingAccountResponse>(rawAccount);
      setAccount(resolvedAccount);
      setPeriods(unwrapList<BillingPeriodResponse>(rawPeriods));
      setOwnPayments(unwrapList<PaymentSummaryResponse>(rawPayments));
    } catch (err: any) {
      setError(err?.detail || err?.message || "Failed to load your personal flat maintenance ledger.");
      setAccount(null);
    } finally {
      setIsLoading(false);
    }
  }, [activeSocietyId, selectedUnitId]);

  useEffect(() => {
    if (canAccessMyDues) {
      fetchMyDues();
    } else {
      setIsLoading(false);
    }
  }, [canAccessMyDues, fetchMyDues]);

  if (!canAccessMyDues) {
    return (
      <AccessDenied message="You do not have permission to access personal flat maintenance billing for this society." />
    );
  }

  const handleOpenPayModal = (suggestedAmount?: number) => {
    if (!account?.unitId) return;
    const defaultAmt = suggestedAmount ?? account.currentDue;
    setPayAmount(defaultAmt > 0 ? defaultAmt.toFixed(2) : "");
    setPaymentMethod("UPI");
    setActiveOrder(null);
    setUtrNumber("");
    setUtrNotes("");
    setPayError(null);
    setPaySuccessMessage(null);
    setIsPayModalOpen(true);
  };

  const handleCopy = async (label: string, value?: string | null) => {
    if (!value) return;
    try {
      await navigator.clipboard?.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      // Clipboard may be restricted in headless/non-HTTPS environments
    }
  };

  const handleInitiateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account?.unitId) return;
    const numericAmount = Number(payAmount);
    if (!numericAmount || numericAmount <= 0) {
      setPayError("Enter a valid payment amount greater than ₹0.");
      return;
    }

    setIsCreatingOrder(true);
    setPayError(null);
    try {
      const rawOrder = await endpoints.payments.createOrder({
        unitId: account.unitId,
        amount: numericAmount,
        gatewayName: "DIRECT_UPI",
        description: `Monthly Maintenance - ${account.unitName}`,
      });
      const resolved = unwrapObject<PaymentOrderResult>(rawOrder);
      if (!resolved) {
        setPayError("Could not initialize payment order details.");
        return;
      }
      setActiveOrder(resolved);
    } catch (err: any) {
      setPayError(
        err?.detail ||
          err?.message ||
          "Society bank/UPI destination is not configured yet. Ask the Society Admin to configure Direct UPI in Payments."
      );
    } finally {
      setIsCreatingOrder(false);
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder?.orderId) {
      setPayError("Active payment order ID is missing. Please re-initiate the order.");
      return;
    }
    const cleanUtr = utrNumber.trim().toUpperCase();
    if (paymentMethod === "UPI" && !/^[0-9]{12}$/.test(cleanUtr)) {
      setPayError("UPI Reference / RRN must be an exact 12-digit number.");
      return;
    }
    if (paymentMethod === "BANK_TRANSFER" && !/^[A-Za-z0-9]{10,35}$/.test(cleanUtr)) {
      setPayError("Bank UTR reference must be 10–35 alphanumeric characters.");
      return;
    }

    setIsSubmittingUtr(true);
    setPayError(null);
    try {
      await endpoints.payments.submitOrderUtr(activeOrder.orderId, {
        utrNumber: cleanUtr,
        paymentMethod,
        notes: utrNotes.trim() || `Own flat payment (${account?.unitName || ""})`,
      });
      setPaySuccessMessage(
        `UTR ${cleanUtr} submitted in PENDING verification state. Per BR-BILL-001f maker-checker controls, another authorized society officer verifies bank receipt before settlement.`
      );
      setActiveOrder(null);
      await fetchMyDues();
    } catch (err: any) {
      setPayError(err?.detail || err?.message || "Failed to submit UTR reference.");
    } finally {
      setIsSubmittingUtr(false);
    }
  };

  const roleBadgeLabel =
    isSocietyAdmin && !isAccountant
      ? "Society Admin (Flat Owner)"
      : isAccountant && !isSocietyAdmin
      ? "Accountant (Flat Owner)"
      : roles[0] || "Society Officer";

  const pendingPaymentsCount = ownPayments.filter((p) => p.status === "PENDING").length;
  const confirmedPaymentsCount = ownPayments.filter((p) => p.status === "SUCCESS").length;
  const hasLinkedFlat = Boolean(account?.unitId && account.unitId.length > 0);
  const ownedUnits = account?.units || [];

  return (
    <div className="flex flex-col w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col">
          <div className="flex items-center gap-2 mb-1 text-slate-400 text-xs font-semibold uppercase tracking-wider">
            <span>Personal Flat Ledger</span>
            <span className="h-1 w-1 rounded-full bg-slate-300" />
            <span className="text-[#006a61] font-bold">{roleBadgeLabel}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#070235]">
            My Flat Maintenance &amp; Dues
          </h1>
          <p className="text-xs text-slate-500 max-w-3xl mt-1">
            View maintenance bills strictly for your own occupied flat(s) in{" "}
            <span className="font-semibold text-slate-700">
              {currentSociety?.societyName || "your society"}
            </span>{" "}
            and pay directly via ₹0-fee UPI or Bank transfer without needing a separate resident role.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => fetchMyDues()}
            className="h-10 px-3.5 bg-white text-slate-800 hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold shadow-sm transition-colors flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 text-slate-500 ${isLoading ? "animate-spin" : ""}`} />
            <span>Refresh Ledger</span>
          </button>
          {hasLinkedFlat && (account?.currentDue ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => handleOpenPayModal(account?.currentDue)}
              className="h-10 px-4 bg-[#070235] text-white hover:bg-[#1e1b4b] rounded-xl text-xs font-semibold shadow-md transition-all flex items-center gap-1.5"
            >
              <CreditCard className="w-4 h-4" />
              <span>Pay Maintenance ({formatCurrency(account?.currentDue)})</span>
            </button>
          )}
        </div>
      </div>

      {/* Multi-flat Switcher (if officer owns 2+ units) */}
      {ownedUnits.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 mr-1">Your Flats:</span>
          {ownedUnits.map((u) => {
            const isSelected = (selectedUnitId || account?.unitId) === u.unitId;
            return (
              <button
                key={u.unitId}
                type="button"
                onClick={() => setSelectedUnitId(u.unitId)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
                  isSelected
                    ? "bg-[#070235] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>{u.unitName}</span>
                {u.currentDue > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] ${
                      isSelected ? "bg-white/20 text-white" : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {formatCurrency(u.currentDue)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {paySuccessMessage && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{paySuccessMessage}</span>
        </div>
      )}

      {isLoading ? (
        <div className="bg-white rounded-2xl p-12 border border-slate-200/80 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-[#070235]" />
          <span>Loading your flat billing account...</span>
        </div>
      ) : !hasLinkedFlat ? (
        <div className="bg-white rounded-2xl p-8 border border-slate-200/80 shadow-sm text-center max-w-2xl mx-auto">
          <div className="mx-auto mb-4 h-14 w-14 rounded-2xl bg-[#eaedff] flex items-center justify-center text-[#070235]">
            <Wallet className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">No Flat Linked to Your Profile Yet</h2>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            Your account does not have an active residential unit occupancy in this society. External accountants without flat ownership see this clean empty state rather than other residents&apos; dues. If you own or occupy a flat in this society, link your flat in the Residents Directory.
          </p>
          {canManageResidents && (
            <div className="mt-5">
              <Link
                href="/residents"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#070235] text-white text-xs font-bold hover:bg-[#1e1b4b]"
              >
                <Building2 className="w-4 h-4" />
                <span>Open Residents Directory to Link Flat</span>
              </Link>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 relative overflow-hidden">
              <div className="h-1 w-full bg-[#070235] absolute top-0 left-0" />
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                My Occupied Flat
              </div>
              <div className="text-xl font-bold text-slate-900 mt-2">{account?.unitName}</div>
              <div className="text-xs text-slate-500 mt-1">
                Account: {account?.accountNumber || "Standard Unit Ledger"}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 relative overflow-hidden">
              <div className="h-1 w-full bg-[#ba1a1a] absolute top-0 left-0" />
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Current Maintenance Due
              </div>
              <div
                className={`text-xl font-bold mt-2 tabular-nums ${
                  (account?.currentDue ?? 0) > 0 ? "text-[#ba1a1a]" : "text-[#006a61]"
                }`}
              >
                {formatCurrency(account?.currentDue)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {(account?.currentDue ?? 0) > 0
                  ? "Payable via Direct UPI / Bank Transfer"
                  : "All dues settled"}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 relative overflow-hidden">
              <div className="h-1 w-full bg-[#006a61] absolute top-0 left-0" />
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Advance Credit Balance
              </div>
              <div className="text-xl font-bold text-[#006a61] mt-2 tabular-nums">
                {formatCurrency(account?.advanceBalance)}
              </div>
              <div className="text-xs text-slate-500 mt-1">Auto-adjusted in future cycles</div>
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 relative overflow-hidden">
              <div className="h-1 w-full bg-[#5b598c] absolute top-0 left-0" />
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                My Payments Status
              </div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                {confirmedPaymentsCount} Settled
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {pendingPaymentsCount > 0
                  ? `${pendingPaymentsCount} awaiting checker verification`
                  : "No pending UTR verifications"}
              </div>
            </div>
          </div>

          {/* Maker-Checker Governance Banner */}
          <div className="p-3.5 rounded-2xl bg-[#f2f3ff] border border-slate-200 flex items-start gap-3 text-xs text-slate-700">
            <ShieldCheck className="w-4 h-4 text-[#070235] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-[#070235]">Financial Separation of Duties Active:</span>{" "}
              Your own flat payments are paid under your existing role. When another Society Admin or Accountant is active in this society, they verify your bank/UPI UTR to preserve audit integrity.
            </div>
          </div>

          {/* Invoices Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#070235]" />
                <h2 className="text-sm font-bold text-slate-900">
                  Maintenance Invoices ({account?.invoices.length ?? 0})
                </h2>
              </div>
            </div>

            {!account?.invoices || account.invoices.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No maintenance bills have been issued for {account?.unitName} yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f2f3ff] text-slate-600 font-semibold">
                    <tr>
                      <th className="p-3.5">Invoice #</th>
                      <th className="p-3.5">Billing Cycle</th>
                      <th className="p-3.5">Due Date</th>
                      <th className="p-3.5 text-right">Total</th>
                      <th className="p-3.5 text-right">Paid</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {account.invoices.map((inv) => {
                      const matchedPeriod = periods.find((p) => p.name === inv.billingPeriod);
                      const cycleLabel = matchedPeriod
                        ? getBillingCollectionInfo(matchedPeriod).shortLabel
                        : inv.billingPeriod || "Cycle";
                      const outstanding =
                        inv.outstandingAmount ?? Math.max(0, inv.totalAmount - inv.paidAmount);
                      const isPaid = inv.status === "PAID" || outstanding <= 0;

                      return (
                        <tr key={inv.id} className="hover:bg-slate-50/70">
                          <td className="p-3.5 font-mono font-bold text-slate-900">
                            {inv.invoiceNumber}
                          </td>
                          <td className="p-3.5 text-slate-700 font-medium">{cycleLabel}</td>
                          <td className="p-3.5 text-slate-500">
                            {inv.dueDate ? formatDate(inv.dueDate) : "—"}
                          </td>
                          <td className="p-3.5 text-right font-bold text-slate-900 tabular-nums">
                            {formatCurrency(inv.totalAmount)}
                          </td>
                          <td className="p-3.5 text-right text-emerald-700 font-semibold tabular-nums">
                            {formatCurrency(inv.paidAmount)}
                          </td>
                          <td className="p-3.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isPaid
                                  ? "bg-emerald-100 text-emerald-800"
                                  : inv.status === "OVERDUE"
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                          <td className="p-3.5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedInvoice(inv)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View</span>
                              </button>
                              {!isPaid && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenPayModal(outstanding)}
                                  className="px-2.5 py-1 rounded-lg bg-[#070235] hover:bg-[#1e1b4b] text-white font-bold inline-flex items-center gap-1"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>Pay Now</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Personal Payment History Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#070235]" />
              <h2 className="text-sm font-bold text-slate-900">
                My Payment Submissions ({ownPayments.length})
              </h2>
            </div>

            {ownPayments.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No payment records submitted for {account?.unitName} yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f2f3ff] text-slate-600 font-semibold">
                    <tr>
                      <th className="p-3.5">Payment Ref</th>
                      <th className="p-3.5">Date</th>
                      <th className="p-3.5">Method</th>
                      <th className="p-3.5">UTR / Ref</th>
                      <th className="p-3.5 text-right">Amount</th>
                      <th className="p-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ownPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="p-3.5 font-mono font-bold text-slate-900">
                          {p.paymentReference || p.paymentNumber || p.id.substring(0, 8)}
                        </td>
                        <td className="p-3.5 text-slate-500">
                          {formatDate(p.confirmedAt || p.paymentDate || p.paidAt || p.createdAt)}
                        </td>
                        <td className="p-3.5 text-slate-700 font-medium">{p.paymentMethod}</td>
                        <td className="p-3.5 font-mono text-slate-600">
                          {p.externalReference || p.transactionReference || "—"}
                        </td>
                        <td className="p-3.5 text-right font-bold text-slate-900 tabular-nums">
                          {formatCurrency(p.amount)}
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              p.status === "SUCCESS"
                                ? "bg-emerald-100 text-emerald-800"
                                : p.status === "PENDING"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {p.status === "PENDING" && <Clock className="w-3 h-3" />}
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Invoice Breakdown Modal */}
      <Modal
        isOpen={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoice(null)}
        title={`Invoice Breakdown — ${selectedInvoice?.invoiceNumber || ""}`}
        maxWidth="md"
      >
        {selectedInvoice && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-[#f2f3ff] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-500 font-semibold uppercase">Flat</div>
                <div className="text-sm font-bold text-[#070235]">{account?.unitName}</div>
              </div>
              <div className="sm:text-right">
                <div className="text-[11px] text-slate-500 font-semibold uppercase">Due Date</div>
                <div className="text-sm font-bold text-slate-900">
                  {selectedInvoice.dueDate ? formatDate(selectedInvoice.dueDate) : "—"}
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600 font-semibold">
                  <tr>
                    <th className="p-3">Charge Item</th>
                    <th className="p-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(selectedInvoice.lineItems || []).map((li, idx) => (
                    <tr key={idx}>
                      <td className="p-3 text-slate-800 font-medium">{li.title}</td>
                      <td className="p-3 text-right font-bold text-slate-900 tabular-nums">
                        {formatCurrency(li.amount)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#f2f3ff] font-bold">
                    <td className="p-3 text-[#070235]">Invoice Total</td>
                    <td className="p-3 text-right text-[#070235] text-sm tabular-nums">
                      {formatCurrency(selectedInvoice.totalAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Zero-Fee Direct UPI / Bank Payment Modal */}
      <Modal
        isOpen={isPayModalOpen}
        onClose={() => setIsPayModalOpen(false)}
        title={`Pay Maintenance — ${account?.unitName || ""}`}
        maxWidth="md"
      >
        <div className="space-y-4 text-xs">
          {payError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{payError}</span>
            </div>
          )}

          {!activeOrder ? (
            <form onSubmit={handleInitiateOrder} className="space-y-4">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2">
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>
                  Zero-Fee Direct Society Transfer: Pay directly into the society bank/UPI account and enter your 12-digit UTR for audit verification.
                </span>
              </div>

              <div>
                <label
                  htmlFor="my-dues-pay-amount"
                  className="block text-[11px] font-bold uppercase text-slate-500 mb-1"
                >
                  Amount to Pay (₹)
                </label>
                <input
                  id="my-dues-pay-amount"
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-900 font-bold text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsPayModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingOrder}
                  className="px-4 py-2 rounded-xl bg-[#070235] hover:bg-[#1e1b4b] disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5"
                >
                  {isCreatingOrder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Get Society UPI / Bank Details</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmitUtr} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#f2f3ff] border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#070235]">
                    Order {activeOrder.orderReference}
                  </span>
                  <span className="font-bold text-slate-900">
                    {formatCurrency(activeOrder.amount)}
                  </span>
                </div>

                {activeOrder.payeeUpiId && (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-lg border border-slate-200">
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] uppercase text-slate-400 font-bold">
                        Society UPI VPA
                      </div>
                      <div className="font-mono font-bold text-slate-900 break-all">
                        {activeOrder.payeeUpiId}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy("upi", activeOrder.payeeUpiId)}
                      className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedField === "upi" ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                )}

                {activeOrder.bankAccountNumber && (
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] uppercase text-slate-400 font-bold">
                      <Landmark className="w-3 h-3 shrink-0" />
                      <span>NEFT / IMPS Bank Account ({activeOrder.bankName || "Society Bank"})</span>
                    </div>
                    <div className="font-mono font-bold text-slate-900 break-all">
                      A/C: {activeOrder.bankAccountNumber} • IFSC: {activeOrder.ifscCode}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("UPI")}
                  className={`py-2 rounded-xl font-bold border ${
                    paymentMethod === "UPI"
                      ? "bg-[#070235] text-white border-[#070235]"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  UPI (12-digit RRN)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("BANK_TRANSFER")}
                  className={`py-2 rounded-xl font-bold border ${
                    paymentMethod === "BANK_TRANSFER"
                      ? "bg-[#070235] text-white border-[#070235]"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  NEFT / IMPS Bank UTR
                </button>
              </div>

              <div>
                <label
                  htmlFor="my-dues-utr-input"
                  className="block text-[11px] font-bold uppercase text-slate-500 mb-1"
                >
                  {paymentMethod === "UPI" ? "12-Digit UPI RRN / UTR" : "Bank Transaction UTR"}
                </label>
                <input
                  id="my-dues-utr-input"
                  type="text"
                  required
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  placeholder={paymentMethod === "UPI" ? "e.g. 601234567890" : "e.g. NEFT202612031234"}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono font-bold"
                />
              </div>

              <div>
                <label
                  htmlFor="my-dues-utr-notes"
                  className="block text-[11px] font-bold uppercase text-slate-500 mb-1"
                >
                  Payment Note (Optional)
                </label>
                <input
                  id="my-dues-utr-notes"
                  type="text"
                  value={utrNotes}
                  onChange={(e) => setUtrNotes(e.target.value)}
                  placeholder="Paid via GPay / NetBanking"
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setActiveOrder(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingUtr}
                  className="px-4 py-2 rounded-xl bg-[#006a61] hover:bg-[#00554e] disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5"
                >
                  {isSubmittingUtr && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Submit UTR for Verification</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
}
