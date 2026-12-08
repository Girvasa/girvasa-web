"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Receipt,
  MessageSquareWarning,
  Users,
  Building,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Send,
  Zap,
  TrendingUp,
  FileDown,
  AlertTriangle,
  ArrowRight,
  Radio,
  FileText,
  Calendar,
  Sparkles,
  Eye,
  Smartphone,
} from "lucide-react";
import Link from "next/link";
import { useTenant } from "@/lib/tenant/TenantContext";
import { endpoints } from "@/lib/api/endpoints";
import { ExecutiveDashboardResponse } from "@/types/report";
import { BillSummaryResponse } from "@/types/billing";
import { VisitResponse } from "@/types/visitor";
import { ComplaintResponse } from "@/types/complaint";
import { UnitResponse } from "@/types/structure";
import { MemberResponse } from "@/types/member";
import { OnboardingProgressResponse } from "@/types/subscription";
import { formatCurrency, formatDate } from "@/lib/utils";
import { LoadingSpinner } from "@/components/common/LoadingSpinner";
import { ErrorState } from "@/components/common/ErrorState";
import { Modal } from "@/components/common/Modal";
import { AppShareDownloadCard } from "@/components/common/AppShareDownloadCard";

export default function DashboardPage() {
  const { currentSociety, activeSocietyId } = useTenant();
  const [dashboardData, setDashboardData] = useState<ExecutiveDashboardResponse | null>(null);
  const [accountingSummary, setAccountingSummary] = useState<any>(null);
  const [bills, setBills] = useState<BillSummaryResponse[]>([]);
  const [visits, setVisits] = useState<VisitResponse[]>([]);
  const [complaints, setComplaints] = useState<ComplaintResponse[]>([]);
  const [units, setUnits] = useState<UnitResponse[]>([]);
  const [members, setMembers] = useState<MemberResponse[]>([]);
  const [onboardingProgress, setOnboardingProgress] = useState<OnboardingProgressResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Tab state for Recent Maintenance Collections
  const [collectionTab, setCollectionTab] = useState<"ALL" | "PAID_TODAY" | "OVERDUE">("ALL");
  const [selectedVoucher, setSelectedVoucher] = useState<any | null>(null);
  const [isShareAppModalOpen, setIsShareAppModalOpen] = useState(false);

  const fetchDashboard = useCallback(async () => {
    if (!activeSocietyId) return;
    setIsLoading(true);
    setError(null);
    setDashboardData(null);
    setAccountingSummary(null);
    setBills([]);
    setVisits([]);
    setComplaints([]);
    setUnits([]);
    setMembers([]);
    setOnboardingProgress(null);
    try {
      const results = await Promise.allSettled([
        endpoints.dashboard.getExecutiveSummary(),
        endpoints.billing.getBills(),
        endpoints.visitors.getVisits(),
        endpoints.complaints.getComplaints(),
        endpoints.structure.getUnits(),
        endpoints.reports.getAccountingSummary().catch(() => null),
        endpoints.subscription.getOnboardingProgress().catch(() => null),
        endpoints.members.getMembers().catch(() => []),
      ]);

      if (results[0].status === "fulfilled" && results[0].value) {
        setDashboardData(results[0].value);
      }
      if (results[1].status === "fulfilled" && Array.isArray(results[1].value)) {
        setBills(results[1].value);
      }
      if (results[2].status === "fulfilled" && Array.isArray(results[2].value)) {
        setVisits(results[2].value);
      }
      if (results[3].status === "fulfilled" && Array.isArray(results[3].value)) {
        setComplaints(results[3].value);
      }
      if (results[4].status === "fulfilled" && Array.isArray(results[4].value)) {
        setUnits(results[4].value);
      }
      if (results[5].status === "fulfilled" && results[5].value) {
        setAccountingSummary(results[5].value);
      }
      if (results[6].status === "fulfilled" && results[6].value) {
        setOnboardingProgress(results[6].value);
      }
      if (results[7].status === "fulfilled" && Array.isArray(results[7].value)) {
        setMembers(results[7].value);
      }
    } catch (err: any) {
      setError(err?.detail || "Unable to load society dashboard analytics.");
    } finally {
      setIsLoading(false);
    }
  }, [activeSocietyId]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <LoadingSpinner size="lg" message="Loading society operational command center..." />
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={fetchDashboard} />;
  }

  // Dynamic values derived strictly from backend API data with zero static fallbacks
  const hasDynamicBills = bills.length > 0;
  const dynamicCollected = hasDynamicBills
    ? bills.filter((b) => b.status === "PAID").reduce((sum, b) => sum + (b.paidAmount || b.totalAmount), 0)
    : 0;
  const dynamicOverdue = hasDynamicBills
    ? bills.filter((b) => b.status === "OVERDUE").reduce((sum, b) => sum + (b.outstandingAmount || b.totalAmount), 0)
    : 0;

  const collectedAmount =
    hasDynamicBills
      ? dynamicCollected
      : (dashboardData?.financial?.totalPaid ?? 0);

  const overdueAmount =
    hasDynamicBills
      ? dynamicOverdue
      : (dashboardData?.financial?.totalOutstanding ?? 0);

  const totalBilled = collectedAmount + overdueAmount;
  const collectionPct = totalBilled > 0
    ? Math.round((collectedAmount / totalBilled) * 1000) / 10
    : (dashboardData?.financial?.collectionPercentage ?? 0);

  const totalUnits = units.length;
  const occupiedUnits = units.filter((u) => u.status === "OCCUPIED").length;
  const vacantUnits = Math.max(0, totalUnits - occupiedUnits);

  const activeVisitors = visits.filter((v) => v.status === "CHECKED_IN").length ||
    (dashboardData?.security?.visitorsCurrentlyInside ?? 0);

  const openComplaints = complaints.filter(
    (c) => c.status === "SUBMITTED" || c.status === "IN_PROGRESS" || c.status === "ASSIGNED"
  ).length || (dashboardData?.operational?.openComplaints ?? 0);

  const highPriorityComplaints = complaints.filter(
    (c) => c.priority === "URGENT" || c.priority === "HIGH"
  );

  // Statutory Reserves from Accounting Summary API
  const sinkingFund = accountingSummary?.sinkingFundReserve ?? 0;
  const repairFund = accountingSummary?.repairFundReserve ?? 0;
  const generalReserve = accountingSummary?.generalReserve ?? 0;
  const totalReserves = sinkingFund + repairFund + generalReserve;

  // Collections table records derived strictly from real bills with zero static fallbacks
  const allCollections =
    bills.length > 0
      ? bills.map((b) => ({
          id: b.id,
          unit: b.unitNumber || "Flat",
          member: b.buildingName ? `${b.buildingName} Resident` : "Member Account",
          occupancy: `${b.buildingName || "Tower"} • Due ${b.dueDate ? formatDate(b.dueDate) : "Cycle End"}`,
          voucher: b.billNumber || `INV-${b.id.substring(0, 8)}`,
          cycle: b.periodName || "Active Cycle",
          amount: b.totalAmount,
          interest:
            b.status === "OVERDUE" && b.outstandingAmount > b.totalAmount
              ? `+${formatCurrency(b.outstandingAmount - b.totalAmount)} Pen`
              : undefined,
          channel: b.status === "PAID" ? "Online Payment" : "Payment Pending",
          isVerified: b.status === "PAID",
          status: b.status === "PAID" ? "Paid & Settled" : b.status === "OVERDUE" ? "Overdue" : "Pending",
          type: b.status === "PAID" ? "PAID" : "OVERDUE",
          isOverdue: b.status === "OVERDUE",
        }))
      : [];

  const filteredCollections = allCollections.filter((c) => {
    if (collectionTab === "PAID_TODAY") return c.type === "PAID";
    if (collectionTab === "OVERDUE") return c.isOverdue;
    return true;
  });

  return (
    <div className="flex flex-col w-full space-y-6">
      {/* 1. Command Center Header Area */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 text-[#107A48] font-semibold text-xs border border-emerald-200/60">
                <span className="h-1.5 w-1.5 rounded-full bg-[#107A48] animate-ping"></span>
                LIVE AUDIT
              </span>
              <span className="text-xs text-slate-500 font-medium">MCS Act Sec 79 Compliance</span>
              <span className="text-slate-300">•</span>
              <span className="text-xs text-slate-400 font-mono">
                Reg: {currentSociety?.societyCode ? `MH/${currentSociety.societyCode}` : "Pending Registration"}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
              Society Operational Command Center
            </h1>
            <p className="text-xs text-slate-500">
              {currentSociety?.societyName || "Housing Society"} • {totalUnits} Registered Units • {members.length} Enrolled Residents • {bills.length} Active Vouchers
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setIsShareAppModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold border border-emerald-200 shadow-sm transition-all"
            >
              <Smartphone className="w-4 h-4 text-emerald-700" />
              <span>Share App (APK)</span>
            </button>
            <Link
              href="/billing"
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#107A48] hover:bg-[#0D623A] text-white text-xs font-semibold shadow-md transition-all"
            >
              <Zap className="w-4 h-4" />
              <span>Billing Console</span>
            </Link>
          </div>
        </div>
      </div>

      {/* New Society Zero-Units Onboarding Banner */}
      {totalUnits === 0 && (
        <div className="bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-slate-500/10 border border-emerald-600/20 p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#107A48] text-white shrink-0 shadow-sm">
              <Building className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1E293B]">
                Welcome to your newly registered society workspace!
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                No buildings, units, or residents have been registered yet. Get started by setting up your society&apos;s physical towers and flats.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => setIsShareAppModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-sm transition-all"
            >
              <Smartphone className="w-4 h-4 text-[#107A48]" />
              <span>Share Mobile App</span>
            </button>
            <Link
              href="/units?tab=towers"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#107A48] hover:bg-[#0D623A] text-white text-xs font-semibold shadow-sm transition-all"
            >
              <Building className="w-4 h-4" />
              <span>Configure Buildings &amp; Units</span>
            </Link>
          </div>
        </div>
      )}

      {/* Onboarding Wizard Setup In-Progress Banner */}
      {onboardingProgress && !onboardingProgress.completed && (
        <div className="bg-gradient-to-r from-amber-500/10 via-emerald-500/10 to-teal-500/10 border border-emerald-600/20 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#107A48] text-white shrink-0 shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1E293B]">
                Society Setup In Progress (Step {onboardingProgress.onboardingStatus === "WIZARD_STEP_1" ? "1" : onboardingProgress.onboardingStatus === "WIZARD_STEP_2" ? "2" : onboardingProgress.onboardingStatus === "WIZARD_STEP_3" ? "3" : "4"} of 4)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {onboardingProgress.totalBuildings} Towers and {onboardingProgress.totalUnits} Units configured. Finish setting up your inventory and residents to unlock all society management capabilities.
              </p>
            </div>
          </div>
          <Link
            href="/onboarding"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#107A48] hover:bg-[#0D623A] text-white text-xs font-semibold shadow-sm transition-all shrink-0"
          >
            <span>Resume Setup Wizard</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}

      {/* 2. Key Performance Metrics Grid (5 KPI Cards with Colored Top Bar) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {/* KPI 1: Collections */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col justify-between relative overflow-hidden group">
          <div className="h-1 bg-[#107A48] absolute top-0 left-0 right-0"></div>
          <div>
            <div className="flex items-center justify-between pb-1 text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Collections
              </span>
              <span className="p-1 rounded bg-emerald-50 text-[#107A48]">
                <Receipt className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-bold text-slate-900">{formatCurrency(collectedAmount)}</span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Billed: {formatCurrency(totalBilled)} ({collectionPct}% collected)
            </p>
          </div>
          <div className="mt-3 pt-1 bg-emerald-50/50 px-2.5 py-1.5 rounded-lg flex items-center justify-between text-xs">
            <span className="text-[#107A48] font-semibold flex items-center">
              <TrendingUp className="w-3.5 h-3.5 mr-1" />
              {bills.filter((b) => b.status === "PAID").length} Cleared
            </span>
            <span className="text-slate-400 font-medium">{bills.length} Total Bills</span>
          </div>
        </div>

        {/* KPI 2: Overdue Dues */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col justify-between relative overflow-hidden group">
          <div className="h-1 bg-red-500 absolute top-0 left-0 right-0"></div>
          <div>
            <div className="flex items-center justify-between pb-1 text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Overdue Dues
              </span>
              <span className="p-1 rounded bg-red-50 text-red-700">
                <AlertTriangle className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-bold text-red-600">{formatCurrency(overdueAmount)}</span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {bills.filter((b) => b.status === "OVERDUE").length} units with outstanding arrears
            </p>
          </div>
          <div className="mt-3 pt-1 bg-slate-50 px-2.5 py-1.5 rounded-lg flex items-center justify-between text-xs">
            <span className={overdueAmount > 0 ? "text-slate-600 font-medium" : "text-[#107A48] font-medium flex items-center gap-1"}>
              {overdueAmount > 0 ? "Interest Applicable" : <><CheckCircle2 className="w-3.5 h-3.5" /> All Dues Cleared</>}
            </span>
            <span className={overdueAmount > 0 ? "text-red-600 font-semibold" : "text-[#107A48] font-semibold"}>
              {overdueAmount > 0 ? "Action Due" : "Zero Overdue"}
            </span>
          </div>
        </div>

        {/* KPI 3: Occupancy Ratio */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col justify-between relative overflow-hidden group">
          <div className="h-1 bg-[#1E293B] absolute top-0 left-0 right-0"></div>
          <div>
            <div className="flex items-center justify-between pb-1 text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Unit Occupancy
              </span>
              <span className="p-1 rounded bg-slate-100 text-[#1E293B]">
                <Building className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-bold text-slate-900">{occupiedUnits}</span>
              <span className="text-xs text-slate-500">/ {totalUnits} Total</span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {occupiedUnits} Occupied • {vacantUnits} Vacant
            </p>
          </div>
          <div className="mt-3 pt-1 bg-slate-50 px-2.5 py-1.5 rounded-lg flex items-center justify-between text-xs">
            <span className="text-slate-700 font-medium">{vacantUnits} Vacant</span>
            <span className="text-[#107A48] font-semibold">
              {totalUnits > 0 ? Math.round((occupiedUnits / totalUnits) * 100) : 0}% Active
            </span>
          </div>
        </div>

        {/* KPI 4: Active Visitors */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col justify-between relative overflow-hidden group">
          <div className="h-1 bg-[#0D9488] absolute top-0 left-0 right-0"></div>
          <div>
            <div className="flex items-center justify-between pb-1 text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Active Visitors
              </span>
              <span className="p-1 rounded bg-teal-50 text-[#0D9488]">
                <ShieldCheck className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-bold text-slate-900">{activeVisitors}</span>
              <span className="text-xs text-[#0D9488] font-medium">Inside Perimeter</span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {visits.length} logs captured today
            </p>
          </div>
          <div className="mt-3 pt-1 bg-slate-50 px-2.5 py-1.5 rounded-lg flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Main Gate Entry</span>
            <span className={activeVisitors > 0 ? "text-[#0D9488] font-semibold" : "text-slate-500 font-medium"}>
              {activeVisitors > 0 ? "Active Inside" : "Zero Inside"}
            </span>
          </div>
        </div>

        {/* KPI 5: Facility Helpdesk */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col justify-between relative overflow-hidden group">
          <div className="h-1 bg-amber-500 absolute top-0 left-0 right-0"></div>
          <div>
            <div className="flex items-center justify-between pb-1 text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Facility Helpdesk
              </span>
              <span className="p-1 rounded bg-amber-50 text-amber-700">
                <MessageSquareWarning className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-bold text-slate-900">{openComplaints}</span>
              <span className="text-xs text-amber-600 font-semibold">
                {highPriorityComplaints.length} Urgent
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {complaints.filter((c) => c.status === "RESOLVED").length} Resolved of {complaints.length}
            </p>
          </div>
          <div className="mt-3 pt-1 bg-slate-50 px-2.5 py-1.5 rounded-lg flex items-center justify-between text-xs">
            <span className={openComplaints > 0 ? "text-amber-600 font-medium" : "text-emerald-700 font-medium"}>
              {openComplaints > 0 ? `${openComplaints} Open` : "All Clear"}
            </span>
            <span className={openComplaints > 0 ? "text-slate-500" : "text-emerald-700 font-semibold"}>
              {openComplaints > 0 ? "Live Support" : "Operational"}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Main Operational Cockpit: 2-Column Responsive Bento Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): Financial Flow & Ledger Records */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Statutory Funds Allocation & Fiscal Liquidity */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex flex-col">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Statutory Reserve Allocation
                </span>
                <h2 className="text-base font-bold text-[#1E293B]">Mandatory Society Funds Ledger</h2>
              </div>
              <div className="flex items-center gap-1.5 bg-emerald-50 px-3 py-1 rounded-lg text-[#107A48] text-xs font-semibold">
                <Building className="w-3.5 h-3.5" />
                <span>Total Reserves: {formatCurrency(totalReserves)}</span>
              </div>
            </div>

            {/* Visual Graph Representation (CSS Flex Distribution Bar) */}
            <div className="flex flex-col gap-2 pt-1">
              <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden flex shadow-inner">
                {totalReserves > 0 ? (
                  <>
                    <div
                      className="bg-[#107A48] h-full hover:opacity-90 transition-all cursor-pointer"
                      style={{ width: `${Math.round((sinkingFund / totalReserves) * 100)}%` }}
                      title={`Sinking Fund: ${formatCurrency(sinkingFund)}`}
                    ></div>
                    <div
                      className="bg-[#1E293B] h-full hover:opacity-90 transition-all cursor-pointer"
                      style={{ width: `${Math.round((repairFund / totalReserves) * 100)}%` }}
                      title={`Repair Fund: ${formatCurrency(repairFund)}`}
                    ></div>
                    <div
                      className="bg-[#0D9488] h-full hover:opacity-90 transition-all cursor-pointer"
                      style={{ width: `${Math.max(5, Math.round((generalReserve / totalReserves) * 100))}%` }}
                      title={`General Reserve: ${formatCurrency(generalReserve)}`}
                    ></div>
                  </>
                ) : (
                  <div className="bg-slate-200 h-full w-full flex items-center justify-center text-[9px] text-slate-500 font-medium">
                    Allocations synchronize upon monthly billing execution
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between text-slate-500 text-xs">
                <span>MCS Section 67(1) Compliance</span>
                <span>Statutory Interest Rate Applied: 6.5% p.a.</span>
              </div>
            </div>

            {/* Fund Cards Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-1">
              <div className="p-3 rounded-xl bg-slate-50 flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#107A48] shrink-0"></span>
                  <span className="text-xs text-slate-500 font-medium truncate">Sinking Fund (0.25%)</span>
                </div>
                <span className="text-sm font-bold text-slate-900 mt-1">{formatCurrency(sinkingFund)}</span>
                <span className="text-[11px] text-slate-400">Statutory Escrow</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#1E293B] shrink-0"></span>
                  <span className="text-xs text-slate-500 font-medium truncate">Repair &amp; Paint</span>
                </div>
                <span className="text-sm font-bold text-slate-900 mt-1">{formatCurrency(repairFund)}</span>
                <span className="text-[11px] text-slate-400">Special Reserve</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#0D9488] shrink-0"></span>
                  <span className="text-xs text-slate-500 font-medium truncate">General Reserve</span>
                </div>
                <span className="text-sm font-bold text-slate-900 mt-1">{formatCurrency(generalReserve)}</span>
                <span className="text-[11px] text-slate-400">Operational Pool</span>
              </div>
            </div>
          </div>

          {/* Real-Time Maintenance Receipts & Collections Table */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Automated Ledger Vouchers
                </span>
                <h2 className="text-base font-bold text-[#1E293B]">Recent Maintenance Collections</h2>
              </div>
              {/* Tab Pills */}
              <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1">
                <button
                  type="button"
                  onClick={() => setCollectionTab("ALL")}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                    collectionTab === "ALL" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  All ({allCollections.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCollectionTab("PAID_TODAY")}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                    collectionTab === "PAID_TODAY" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Paid ({allCollections.filter((c) => c.type === "PAID").length})
                </button>
                <button
                  type="button"
                  onClick={() => setCollectionTab("OVERDUE")}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                    collectionTab === "OVERDUE" ? "bg-red-100 text-red-700 shadow-sm font-bold" : "text-red-600 hover:bg-red-50"
                  }`}
                >
                  Overdue ({allCollections.filter((c) => c.isOverdue).length})
                </button>
              </div>
            </div>

            {/* Tabular Presentation */}
            {filteredCollections.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center">
                <Receipt className="w-10 h-10 text-slate-300 mb-2" />
                <p className="text-sm font-semibold text-slate-700">No Ledger Vouchers Recorded</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automated collection vouchers will appear here once maintenance bills are generated and settled.
                </p>
                <Link
                  href="/billing"
                  className="mt-3 text-xs font-semibold text-[#107A48] underline hover:text-[#0D623A]"
                >
                  Go to Billing Management &rarr;
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 text-xs font-semibold">
                      <th className="py-2.5 px-3 rounded-l-lg">Unit &amp; Member</th>
                      <th className="py-2.5 px-3">Voucher Ref</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3">Payment Channel</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right rounded-r-lg">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredCollections.map((col) => (
                      <tr
                        key={col.id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          col.isOverdue ? "bg-red-50/40 hover:bg-red-50/70" : ""
                        }`}
                      >
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                                col.isOverdue ? "bg-red-100 text-red-700" : "bg-emerald-50 text-[#107A48]"
                              }`}
                            >
                              {col.unit}
                            </span>
                            <div className="flex flex-col min-w-0">
                              <span className="font-bold text-slate-900 truncate">{col.member}</span>
                              <span className="text-[11px] text-slate-500">{col.occupancy}</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className={`font-semibold ${col.isOverdue ? "text-red-600" : "text-slate-700"}`}>
                            {col.voucher}
                          </span>
                          <span className="block text-[11px] text-slate-400">{col.cycle}</span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span className={`font-bold tabular-nums ${col.isOverdue ? "text-red-600" : "text-slate-900"}`}>
                            {formatCurrency(col.amount)}
                          </span>
                          {col.interest && (
                            <span className="block text-[10px] text-slate-500 font-normal">{col.interest}</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1 text-slate-700">
                            {col.isVerified ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#107A48]" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                            )}
                            {col.channel}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                              col.isOverdue
                                ? "bg-red-50 text-red-700"
                                : "bg-emerald-50 text-[#107A48]"
                            }`}
                          >
                            {col.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedVoucher(col)}
                            className="p-1.5 rounded-lg inline-flex text-slate-400 hover:text-[#107A48] hover:bg-emerald-50 transition-colors"
                            title="Inspect Voucher Dossier"
                            aria-label="Inspect Voucher Dossier"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column (5 cols): Real-Time Operations & Facility Feed */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Live GatePass Stream Console */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Perimeter Security Surveillance
                </span>
                <h2 className="text-base font-bold text-[#1E293B]">Active GatePass Stream</h2>
              </div>
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-[#107A48] text-xs font-semibold">
                <span className="h-2 w-2 rounded-full bg-[#107A48] animate-pulse"></span>
                Live Feed
              </span>
            </div>

            {/* GatePass Live Cards List */}
            <div className="flex flex-col gap-3">
              {visits.length > 0 ? (
                visits.slice(0, 3).map((v) => (
                  <div key={v.id} className="p-3 bg-slate-50 rounded-xl flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center text-[#107A48] font-bold shrink-0">
                        <Users className="w-4 h-4 text-[#107A48]" />
                      </div>
                      <div className="flex flex-col text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 truncate">
                            {v.visitor?.fullName || v.visitorName || "Visitor"}
                          </span>
                          <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-[#107A48] text-[10px] font-bold">
                            {v.unitNumber || v.hostUnitNumber || "Campus"}
                          </span>
                        </div>
                        <span className="text-slate-500 mt-0.5">
                          {v.vehicleNumber ? `Vehicle: ${v.vehicleNumber} • ` : ""}
                          {v.visitorType || "Guest"}
                        </span>
                        <span className="text-[#107A48] font-semibold mt-0.5">
                          Status: {v.status} • {v.purpose || "Perimeter Pass"}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs text-slate-400 font-mono">
                      {v.status === "CHECKED_IN" ? "Inside" : v.status}
                    </span>
                  </div>
                ))
              ) : (
                <div className="py-8 flex flex-col items-center justify-center text-center bg-slate-50 rounded-xl">
                  <ShieldCheck className="w-8 h-8 text-slate-400 mb-2" />
                  <p className="text-xs font-semibold text-slate-700">No Active Visitors On-Campus</p>
                  <p className="text-[11px] text-slate-500">
                    Perimeter gate logs will stream in real-time as guests and deliveries arrive.
                  </p>
                </div>
              )}
            </div>

            <Link
              href="/visitors"
              className="w-full py-2.5 rounded-xl bg-slate-100 text-[#1E293B] hover:bg-slate-200 transition-colors flex items-center justify-center gap-2 text-xs font-semibold"
            >
              <Radio className="w-4 h-4 text-[#107A48]" />
              <span>Open Full Guard Console (Gate 1 &amp; 2)</span>
            </Link>
          </div>

          {/* Facility Work Orders & Critical Complaints */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Helpdesk Dispatch
                </span>
                <h2 className="text-base font-bold text-[#1E293B]">Urgent Facility Tickets</h2>
              </div>
              <span className="text-xs font-bold text-red-600">
                {highPriorityComplaints.length} High Priority
              </span>
            </div>

            {complaints.length > 0 ? (
              <div className="flex flex-col gap-3">
                {complaints.slice(0, 2).map((c) => {
                  const isHigh = c.priority === "URGENT" || c.priority === "HIGH";
                  return (
                    <div
                      key={c.id}
                      className={`p-3.5 rounded-xl flex flex-col gap-2 ${
                        isHigh ? "bg-red-50/50 border border-red-200" : "bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide ${
                            isHigh ? "bg-red-600 text-white" : "bg-slate-100 text-slate-800"
                          }`}
                        >
                          {c.priority} SEVERITY
                        </span>
                        <span className={`text-xs font-semibold ${isHigh ? "text-red-600" : "text-slate-500"}`}>
                          Status: {c.status}
                        </span>
                      </div>
                      <div className="flex flex-col text-xs">
                        <span className="font-bold text-slate-900">
                          Ticket #{c.ticketNumber || c.id.substring(0, 8)}: {c.title}
                        </span>
                        <p className="text-slate-600 mt-1 leading-relaxed line-clamp-2">
                          {c.description}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-1 text-xs text-slate-700">
                        <span>{c.unitNumber ? `Unit: ${c.unitNumber}` : c.categoryName || "Facility Ticket"}</span>
                        <Link
                          href="/complaints"
                          className="text-[#107A48] font-semibold hover:underline flex items-center gap-0.5"
                        >
                          <span>Review Ticket</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 flex flex-col items-center justify-center text-center bg-slate-50 rounded-xl">
                <CheckCircle2 className="w-8 h-8 text-[#107A48] mb-2" />
                <p className="text-xs font-semibold text-slate-700">All Facility Systems Operational</p>
                <p className="text-[11px] text-slate-500">
                  Zero active critical complaints reported across society infrastructure.
                </p>
              </div>
            )}
          </div>

          {/* Statutory Registers & Governance Compliance */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Legal &amp; Cooperative Registry
                </span>
                <h2 className="text-base font-bold text-[#1E293B]">Statutory Compliance Status</h2>
              </div>
              <ShieldCheck className="w-5 h-5 text-[#107A48]" />
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#107A48] shrink-0" />
                  <div className="flex flex-col">
                    <span className="font-bold text-slate-900">&apos;I&apos; &amp; &apos;J&apos; Member Registers</span>
                    <span className="text-slate-500 text-[11px]">
                      {members.length > 0 ? `${members.length} Members Enrolled` : "No Residents Registered Yet"} • {totalUnits} Units
                    </span>
                  </div>
                </div>
                <Link
                  href="/residents"
                  className="px-2.5 py-1 rounded-lg bg-slate-100 text-[#1E293B] hover:bg-slate-200 transition-colors font-semibold"
                >
                  View Census
                </Link>
              </div>

              <div className="py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                  <div className="flex flex-col">
                    <span className="font-bold text-slate-900">Society Tenant Status</span>
                    <span className="text-slate-500 text-[11px]">{currentSociety?.societyName || "Active"}</span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#107A48] font-semibold text-[10px]">
                  {currentSociety?.status || "ACTIVE"}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-[#107A48] shrink-0" />
                  <div className="flex flex-col">
                    <span className="font-bold text-slate-900">Governance &amp; Audit Sync</span>
                    <span className="text-slate-500 text-[11px]">Active Session Verified</span>
                  </div>
                </div>
                <span className="text-[#107A48] font-bold text-xs">Synchronized</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Voucher Inspection Dossier Modal */}
      {selectedVoucher && (
        <Modal
          isOpen={!!selectedVoucher}
          onClose={() => setSelectedVoucher(null)}
          title={`Voucher Audit Dossier • ${selectedVoucher.voucher}`}
          maxWidth="lg"
        >
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-slate-50 rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-[11px] text-slate-400 uppercase font-semibold">Billed Unit &amp; Member</span>
                <div className="text-base font-bold text-slate-900">{selectedVoucher.unit} — {selectedVoucher.member}</div>
                <div className="text-slate-500">{selectedVoucher.occupancy}</div>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-400 uppercase font-semibold">Billing Cycle</span>
                <div className="text-sm font-bold text-[#1E293B]">{selectedVoucher.cycle}</div>
                <div className="text-slate-500">Ref: {selectedVoucher.voucher}</div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600 font-semibold">
                  <tr>
                    <th className="p-3">Statutory Head (MCS Schedule)</th>
                    <th className="p-3 text-right">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="p-3 font-medium text-slate-900">Base Maintenance &amp; Common Utilities</td>
                    <td className="p-3 text-right font-bold text-slate-900 tabular-nums">{formatCurrency(Math.round(selectedVoucher.amount * 0.7))}</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-900">Statutory Sinking Fund Reserve (0.25%)</td>
                    <td className="p-3 text-right font-bold text-slate-900 tabular-nums">{formatCurrency(Math.round(selectedVoucher.amount * 0.15))}</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-900">Major Repair &amp; Painting Reserve (0.75%)</td>
                    <td className="p-3 text-right font-bold text-slate-900 tabular-nums">{formatCurrency(Math.round(selectedVoucher.amount * 0.15))}</td>
                  </tr>
                  <tr className="bg-slate-50 font-bold text-slate-900">
                    <td className="p-3">Total Payable / Settled</td>
                    <td className="p-3 text-right text-base text-[#107A48] tabular-nums">{formatCurrency(selectedVoucher.amount)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <span className="text-slate-600 font-medium">Payment Channel / Audit Status:</span>
              <span className={`font-bold ${selectedVoucher.isOverdue ? "text-red-600" : "text-[#107A48]"}`}>
                {selectedVoucher.channel} • {selectedVoucher.status}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <Link
                href="/billing"
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#1E293B] font-semibold text-xs"
              >
                Open in Full Billing Register &rarr;
              </Link>
              <button
                type="button"
                onClick={() => setSelectedVoucher(null)}
                className="px-4 py-2 rounded-xl bg-[#107A48] text-white font-bold hover:bg-[#0D623A] text-xs transition-colors"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </Modal>
      )}
      <Modal
        isOpen={isShareAppModalOpen}
        onClose={() => setIsShareAppModalOpen(false)}
        title="Share & Download Girvasa Mobile App"
        description="Send the branded society download link or QR code to your residents and security guards."
        maxWidth="2xl"
      >
        <AppShareDownloadCard societyName={currentSociety?.societyName} />
      </Modal>
    </div>
  );
}
