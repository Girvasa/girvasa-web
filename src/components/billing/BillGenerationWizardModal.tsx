"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Loader2,
  Play,
  Plus,
  Receipt,
  RefreshCw,
  Sliders,
} from "lucide-react";
import { Modal } from "@/components/common/Modal";
import { endpoints } from "@/lib/api/endpoints";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  BillingPeriodResponse,
  BillingPreviewResponse,
  BillingRunResponse,
  ChargeHeadResponse,
} from "@/types/billing";
import { UnitResponse } from "@/types/structure";

export interface BillGenerationWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBillsGenerated: (run: BillingRunResponse, period: BillingPeriodResponse) => Promise<void> | void;
}

type WizardStep = 1 | 2 | 3;

function unwrapList<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === "object") {
    const obj = raw as { data?: unknown; content?: unknown };
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.content)) return obj.content as T[];
  }
  return [];
}

function formatUtcDate(year: number, monthZeroIndexed: number, day: number): string {
  return new Date(Date.UTC(year, monthZeroIndexed, day)).toISOString().slice(0, 10);
}

function suggestNextBillingPeriod(existing: BillingPeriodResponse[]): {
  name: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
} {
  let targetYear: number;
  let targetMonth: number;

  if (existing.length > 0) {
    const latestEnd = existing
      .map((p) => p.periodEnd)
      .filter(Boolean)
      .sort()
      .pop();
    if (latestEnd) {
      const [y, m] = latestEnd.split("-").map(Number);
      if (!Number.isNaN(y) && !Number.isNaN(m)) {
        const next = new Date(Date.UTC(y, m, 1)); // m is 1-based -> already next month
        targetYear = next.getUTCFullYear();
        targetMonth = next.getUTCMonth();
      } else {
        const now = new Date();
        targetYear = now.getFullYear();
        targetMonth = now.getMonth();
      }
    } else {
      const now = new Date();
      targetYear = now.getFullYear();
      targetMonth = now.getMonth();
    }
  } else {
    const now = new Date();
    targetYear = now.getFullYear();
    targetMonth = now.getMonth();
  }

  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const label = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(targetYear, targetMonth, 1)));

  return {
    name: label,
    periodStart: formatUtcDate(targetYear, targetMonth, 1),
    periodEnd: formatUtcDate(targetYear, targetMonth, lastDay),
    dueDate: formatUtcDate(targetYear, targetMonth, Math.min(15, lastDay)),
  };
}

function sortPeriodsForSelection(list: BillingPeriodResponse[]): BillingPeriodResponse[] {
  const rank: Record<string, number> = { OPEN: 0, UPCOMING: 1, CLOSED: 2 };
  return [...list].sort((a, b) => {
    const rDiff = (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
    if (rDiff !== 0) return rDiff;
    return (b.periodStart || "").localeCompare(a.periodStart || "");
  });
}

function isHeadEffectiveForPeriod(head: ChargeHeadResponse, period: BillingPeriodResponse): boolean {
  if (head.status !== "ACTIVE") return false;
  if (head.effectiveFrom && head.effectiveFrom > period.periodEnd) return false;
  if (head.effectiveTo && head.effectiveTo < period.periodStart) return false;
  return true;
}

function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object") {
    const e = err as { detail?: string; message?: string };
    return e.detail || e.message || fallback;
  }
  return fallback;
}

export const BillGenerationWizardModal: React.FC<BillGenerationWizardModalProps> = ({
  isOpen,
  onClose,
  onBillsGenerated,
}) => {
  const [step, setStep] = useState<WizardStep>(1);
  const [isLoadingContext, setIsLoadingContext] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [wizardError, setWizardError] = useState<string | null>(null);

  const [periods, setPeriods] = useState<BillingPeriodResponse[]>([]);
  const [chargeHeads, setChargeHeads] = useState<ChargeHeadResponse[]>([]);
  const [units, setUnits] = useState<UnitResponse[]>([]);

  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("");
  const [showCreatePeriodForm, setShowCreatePeriodForm] = useState(false);
  const [newPeriodName, setNewPeriodName] = useState("");
  const [newPeriodStart, setNewPeriodStart] = useState("");
  const [newPeriodEnd, setNewPeriodEnd] = useState("");
  const [newDueDate, setNewDueDate] = useState("");

  const [previewUnitId, setPreviewUnitId] = useState<string>("");
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<BillingPreviewResponse | null>(null);

  const [runResult, setRunResult] = useState<BillingRunResponse | null>(null);

  const selectedPeriod = useMemo(
    () => periods.find((p) => p.id === selectedPeriodId) || null,
    [periods, selectedPeriodId]
  );

  const activeChargeHeads = useMemo(
    () => chargeHeads.filter((h) => h.status === "ACTIVE"),
    [chargeHeads]
  );

  const applicableChargeHeads = useMemo(() => {
    if (!selectedPeriod) return activeChargeHeads;
    return activeChargeHeads.filter((h) => isHeadEffectiveForPeriod(h, selectedPeriod));
  }, [activeChargeHeads, selectedPeriod]);

  const applySuggestedPeriodDates = useCallback((existing: BillingPeriodResponse[]) => {
    const suggestion = suggestNextBillingPeriod(existing);
    setNewPeriodName(suggestion.name);
    setNewPeriodStart(suggestion.periodStart);
    setNewPeriodEnd(suggestion.periodEnd);
    setNewDueDate(suggestion.dueDate);
  }, []);

  const loadWizardContext = useCallback(async () => {
    setIsLoadingContext(true);
    setWizardError(null);
    try {
      const [rawPeriods, rawHeads, rawUnits] = await Promise.all([
        endpoints.billing.getBillingPeriods(),
        endpoints.billing.getChargeHeads(),
        endpoints.structure.getUnits(),
      ]);

      const sortedPeriods = sortPeriodsForSelection(unwrapList<BillingPeriodResponse>(rawPeriods));
      const headList = unwrapList<ChargeHeadResponse>(rawHeads);
      const unitList = unwrapList<UnitResponse>(rawUnits);

      setPeriods(sortedPeriods);
      setChargeHeads(headList);
      setUnits(unitList);

      const defaultPeriod =
        sortedPeriods.find((p) => p.status === "OPEN") ||
        sortedPeriods.find((p) => p.status === "UPCOMING") ||
        null;
      setSelectedPeriodId(defaultPeriod?.id || "");
      setShowCreatePeriodForm(!defaultPeriod);
      applySuggestedPeriodDates(sortedPeriods);
      setPreviewUnitId(unitList[0]?.id || "");
    } catch (err) {
      setWizardError(extractApiErrorMessage(err, "Failed to load billing periods and unit configuration."));
    } finally {
      setIsLoadingContext(false);
    }
  }, [applySuggestedPeriodDates]);

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setWizardError(null);
    setPreviewError(null);
    setPreviewResult(null);
    setRunResult(null);
    loadWizardContext();
  }, [isOpen, loadWizardContext]);

  const fetchUnitPreview = useCallback(
    async (unitId: string, headsToUse?: ChargeHeadResponse[]) => {
      if (!unitId) return;
      setIsLoadingPreview(true);
      setPreviewError(null);
      try {
        const headIds = (headsToUse || applicableChargeHeads).map((h) => h.id);
        const preview = await endpoints.billing.previewCalculation(unitId, headIds);
        setPreviewResult(preview);
      } catch (err) {
        setPreviewResult(null);
        setPreviewError(
          extractApiErrorMessage(
            err,
            "Unable to compute preview calculation for this unit."
          )
        );
      } finally {
        setIsLoadingPreview(false);
      }
    },
    [applicableChargeHeads]
  );

  const handleCreateAndOpenPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    setWizardError(null);

    const trimmedName = newPeriodName.trim();
    if (!trimmedName) {
      setWizardError("Billing period name is required.");
      return;
    }
    if (!newPeriodStart || !newPeriodEnd) {
      setWizardError("Period start and end dates are required.");
      return;
    }
    if (newPeriodEnd < newPeriodStart) {
      setWizardError("Period end date cannot be earlier than period start date.");
      return;
    }
    if (newDueDate && newDueDate < newPeriodStart) {
      setWizardError("Due date cannot be earlier than period start date.");
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await endpoints.billing.createBillingPeriod({
        name: trimmedName,
        periodStart: newPeriodStart,
        periodEnd: newPeriodEnd,
        dueDate: newDueDate || undefined,
      });

      const opened =
        created.status === "OPEN"
          ? created
          : await endpoints.billing.updateBillingPeriod(created.id, {
              status: "OPEN",
              version: created.version,
            });

      const updatedPeriods = sortPeriodsForSelection([
        ...periods.filter((p) => p.id !== opened.id),
        opened,
      ]);
      setPeriods(updatedPeriods);
      setSelectedPeriodId(opened.id);
      setShowCreatePeriodForm(false);
      applySuggestedPeriodDates(updatedPeriods);
    } catch (err) {
      setWizardError(extractApiErrorMessage(err, "Failed to create billing period."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenUpcomingPeriod = async (period: BillingPeriodResponse): Promise<BillingPeriodResponse | null> => {
    setIsSubmitting(true);
    setWizardError(null);
    try {
      const opened = await endpoints.billing.updateBillingPeriod(period.id, {
        status: "OPEN",
        version: period.version,
      });
      setPeriods((prev) =>
        sortPeriodsForSelection([...prev.filter((p) => p.id !== opened.id), opened])
      );
      setSelectedPeriodId(opened.id);
      return opened;
    } catch (err) {
      setWizardError(extractApiErrorMessage(err, "Failed to open billing period."));
      return null;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleProceedToPreview = async () => {
    setWizardError(null);
    if (!selectedPeriod) {
      setWizardError("Select or create an OPEN billing period first.");
      return;
    }
    if (selectedPeriod.status === "CLOSED") {
      setWizardError("Closed billing periods cannot generate new bills. Please choose or create another period.");
      return;
    }
    let activePeriod = selectedPeriod;
    if (activePeriod.status === "UPCOMING") {
      const opened = await handleOpenUpcomingPeriod(activePeriod);
      if (!opened) return;
      activePeriod = opened;
    }
    const effectiveHeads = activeChargeHeads.filter((h) => isHeadEffectiveForPeriod(h, activePeriod));
    setStep(2);
    if (previewUnitId) {
      await fetchUnitPreview(previewUnitId, effectiveHeads);
    }
  };

  const handleExecuteBillingRun = async () => {
    if (!selectedPeriod) return;
    setIsSubmitting(true);
    setWizardError(null);
    try {
      const result = await endpoints.billing.generateBills(selectedPeriod.id);
      setRunResult(result);
      await onBillsGenerated(result, selectedPeriod);
    } catch (err) {
      setWizardError(extractApiErrorMessage(err, "Bill generation failed."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSafeClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleSafeClose}
      title="Bill Generation Wizard"
      description="Create or select an open billing cycle, verify calculated charges, and generate invoices."
      maxWidth="2xl"
    >
      <div className="space-y-5 text-xs">
        {/* Stepper Header */}
        <div className="flex items-center gap-2 bg-[#f2f3ff] px-4 py-3 rounded-xl">
          {[
            { num: 1 as WizardStep, label: "1. Billing Period" },
            { num: 2 as WizardStep, label: "2. Calculation Preview" },
            { num: 3 as WizardStep, label: "3. Generate & Summary" },
          ].map((item, idx) => {
            const isActive = step === item.num;
            const isCompleted = step > item.num || (item.num === 3 && Boolean(runResult));
            return (
              <React.Fragment key={item.num}>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-bold ${
                      isCompleted
                        ? "bg-[#006a61] text-white"
                        : isActive
                        ? "bg-[#070235] text-white"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {isCompleted ? "✓" : item.num}
                  </span>
                  <span
                    className={`text-xs ${
                      isActive
                        ? "font-bold text-[#070235]"
                        : isCompleted
                        ? "font-semibold text-slate-800"
                        : "text-slate-500"
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
                {idx < 2 && (
                  <div
                    className={`flex-1 h-0.5 ${
                      step > item.num ? "bg-[#006a61]" : "bg-slate-200"
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Readiness Chips */}
        {!isLoadingContext && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className={`p-3 rounded-xl border flex items-center justify-between ${
                units.length > 0
                  ? "bg-emerald-50/60 border-emerald-200 text-emerald-900"
                  : "bg-amber-50 border-amber-200 text-amber-900"
              }`}
            >
              <div>
                <div className="font-bold">{units.length} Active Units Ready</div>
                <div className="text-[11px] opacity-80">Registered in current society</div>
              </div>
              {units.length === 0 && (
                <Link href="/units" className="underline font-bold text-amber-800">
                  Add Units
                </Link>
              )}
            </div>

            <div
              className={`p-3 rounded-xl border flex items-center justify-between ${
                activeChargeHeads.length > 0
                  ? "bg-emerald-50/60 border-emerald-200 text-emerald-900"
                  : "bg-amber-50 border-amber-200 text-amber-900"
              }`}
            >
              <div>
                <div className="font-bold">
                  {activeChargeHeads.length} Active Charge Head{activeChargeHeads.length === 1 ? "" : "s"}
                </div>
                <div className="text-[11px] opacity-80">
                  {applicableChargeHeads.length} applicable to selected period
                </div>
              </div>
              <Link
                href="/settings"
                className="inline-flex items-center gap-1 font-bold underline"
              >
                <Sliders className="w-3 h-3" />
                <span>Rates</span>
              </Link>
            </div>
          </div>
        )}

        {wizardError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{wizardError}</span>
          </div>
        )}

        {isLoadingContext ? (
          <div className="py-10 flex flex-col items-center justify-center text-slate-500 gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#070235]" />
            <span className="font-semibold text-slate-700">Loading billing periods and charge heads...</span>
          </div>
        ) : step === 1 ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-[#070235]">Select Target Billing Period</span>
              <button
                type="button"
                onClick={() => {
                  setWizardError(null);
                  setShowCreatePeriodForm((prev) => !prev);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#070235]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showCreatePeriodForm ? "Choose Existing Period" : "Create New Period"}</span>
              </button>
            </div>

            {!showCreatePeriodForm && periods.length > 0 && (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {periods.map((period) => {
                  const isSelected = period.id === selectedPeriodId;
                  const isClosed = period.status === "CLOSED";
                  return (
                    <label
                      key={period.id}
                      className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${
                        isSelected
                          ? "border-[#070235] bg-[#f2f3ff]"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      } ${isClosed ? "opacity-60" : ""}`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="billingPeriodSelection"
                          value={period.id}
                          checked={isSelected}
                          onChange={() => {
                            setWizardError(null);
                            setSelectedPeriodId(period.id);
                          }}
                          className="accent-[#070235]"
                        />
                        <div>
                          <div className="font-bold text-slate-900">{period.name}</div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                            <Calendar className="w-3 h-3" />
                            <span>
                              {formatDate(period.periodStart)} – {formatDate(period.periodEnd)}
                            </span>
                            <span>• Due {formatDate(period.dueDate)}</span>
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          period.status === "OPEN"
                            ? "bg-emerald-100 text-emerald-800"
                            : period.status === "UPCOMING"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {period.status}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {(showCreatePeriodForm || periods.length === 0) && (
              <form
                onSubmit={handleCreateAndOpenPeriod}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
              >
                <div className="font-bold text-slate-800">New Billing Period (Creates &amp; Opens Cycle)</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="wizard-period-name" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Period Name
                    </label>
                    <input
                      id="wizard-period-name"
                      type="text"
                      value={newPeriodName}
                      onChange={(e) => setNewPeriodName(e.target.value)}
                      placeholder="e.g. December 2026"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-900 font-medium"
                    />
                  </div>
                  <div>
                    <label htmlFor="wizard-period-start" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Start Date
                    </label>
                    <input
                      id="wizard-period-start"
                      type="date"
                      value={newPeriodStart}
                      onChange={(e) => setNewPeriodStart(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="wizard-period-end" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      End Date
                    </label>
                    <input
                      id="wizard-period-end"
                      type="date"
                      value={newPeriodEnd}
                      onChange={(e) => setNewPeriodEnd(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="wizard-due-date" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Payment Due Date
                    </label>
                    <input
                      id="wizard-due-date"
                      type="date"
                      value={newDueDate}
                      onChange={(e) => setNewDueDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-900"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="h-9 px-4 rounded-lg bg-[#070235] hover:bg-[#1e1b4b] disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Create &amp; Open Period</span>
                  </button>
                </div>
              </form>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handleSafeClose}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting || !selectedPeriod || selectedPeriod.status === "CLOSED"}
                onClick={handleProceedToPreview}
                className="px-4 py-2 rounded-xl bg-[#070235] hover:bg-[#1e1b4b] disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {selectedPeriod?.status === "UPCOMING" ? "Open Period & Preview" : "Next: Preview Calculation"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : step === 2 ? (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#f2f3ff] flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                  Selected Open Cycle
                </div>
                <div className="text-sm font-bold text-[#070235]">
                  {selectedPeriod?.name} ({formatDate(selectedPeriod?.periodStart || "")} –{" "}
                  {formatDate(selectedPeriod?.periodEnd || "")})
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                {applicableChargeHeads.length} Active Charge Head{applicableChargeHeads.length === 1 ? "" : "s"}
              </span>
            </div>

            {units.length > 0 ? (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                  <div className="flex-1">
                    <label htmlFor="wizard-preview-unit" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Sample Unit for Deterministic Server Preview
                    </label>
                    <select
                      id="wizard-preview-unit"
                      value={previewUnitId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setPreviewUnitId(nextId);
                        fetchUnitPreview(nextId);
                      }}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-900 font-semibold"
                    >
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.buildingName ? `${u.buildingName} - ` : ""}
                          {u.unitNumber} ({u.areaSqft ? `${u.areaSqft} sq.ft` : "Area unset"})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={isLoadingPreview || !previewUnitId}
                    onClick={() => fetchUnitPreview(previewUnitId)}
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPreview ? "animate-spin" : ""}`} />
                    <span>Recalculate</span>
                  </button>
                </div>

                {isLoadingPreview ? (
                  <div className="py-8 flex items-center justify-center text-slate-500 gap-2">
                    <Loader2 className="w-5 h-5 animate-spin text-[#070235]" />
                    <span>Calculating charges from server engine...</span>
                  </div>
                ) : previewError ? (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                    <strong>Preview notice:</strong> {previewError}
                  </div>
                ) : previewResult ? (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        Unit {previewResult.buildingName ? `${previewResult.buildingName} - ` : ""}
                        {previewResult.unitNumber}
                      </span>
                      <span className="text-slate-500">
                        Area: {previewResult.areaSqft != null ? `${previewResult.areaSqft} sq.ft` : "N/A"}
                      </span>
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#f2f3ff] text-slate-600 font-semibold">
                        <tr>
                          <th className="p-2.5">Charge Head</th>
                          <th className="p-2.5">Basis</th>
                          <th className="p-2.5 text-right">Qty × Rate</th>
                          <th className="p-2.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewResult.lineItems.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="p-4 text-center text-slate-500">
                              No charge line items calculated. Configure active charge heads in Settings first.
                            </td>
                          </tr>
                        ) : (
                          previewResult.lineItems.map((item) => (
                            <tr key={item.chargeHeadId}>
                              <td className="p-2.5 font-medium text-slate-900">{item.chargeHeadName}</td>
                              <td className="p-2.5 text-slate-500">{item.calculationType}</td>
                              <td className="p-2.5 text-right text-slate-600">
                                {item.quantity} × {formatCurrency(item.unitRate)}
                              </td>
                              <td className="p-2.5 text-right font-bold text-slate-900">
                                {formatCurrency(item.amount)}
                              </td>
                            </tr>
                          ))
                        )}
                        <tr className="bg-[#f2f3ff] font-bold">
                          <td colSpan={3} className="p-2.5 text-slate-900">
                            Projected Unit Total
                          </td>
                          <td className="p-2.5 text-right text-[#070235] text-sm">
                            {formatCurrency(previewResult.totalAmount)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                No active units found in this society. Add active flats under Units &amp; Flats before running bill generation.
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setWizardError(null);
                  setStep(1);
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={units.length === 0 || applicableChargeHeads.length === 0}
                onClick={() => {
                  setWizardError(null);
                  setStep(3);
                }}
                className="px-4 py-2 rounded-xl bg-[#070235] hover:bg-[#1e1b4b] disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5"
              >
                <span>Next: Review &amp; Generate</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {!runResult ? (
              <>
                <div className="p-4 rounded-xl bg-[#f2f3ff] border border-slate-200 space-y-2">
                  <div className="flex items-center gap-2 text-[#070235] font-bold text-sm">
                    <Receipt className="w-4 h-4" />
                    <span>Confirm Batch Bill Generation Run</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Billing Cycle</div>
                      <div className="font-bold text-slate-900 mt-0.5">{selectedPeriod?.name}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Active Units</div>
                      <div className="font-bold text-slate-900 mt-0.5">{units.length} Flats</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Charge Heads</div>
                      <div className="font-bold text-slate-900 mt-0.5">{applicableChargeHeads.length} Active</div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600 pt-1">
                    Bills are generated idempotently per unit for this period. Any unit already billed in{" "}
                    <strong>{selectedPeriod?.name}</strong> is automatically skipped without duplicate charges.
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setWizardError(null);
                      setStep(2);
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-semibold inline-flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting || !selectedPeriod}
                    onClick={handleExecuteBillingRun}
                    className="px-5 py-2.5 rounded-xl bg-[#006a61] hover:bg-[#00554d] disabled:opacity-50 text-white font-bold inline-flex items-center gap-2 shadow-sm"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4 fill-white" />
                    )}
                    <span>{isSubmitting ? "Generating Bills..." : "Generate Bills Now"}</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    runResult.status === "FAILED"
                      ? "bg-red-50 border-red-200"
                      : runResult.failedUnits > 0 || runResult.status === "COMPLETED_WITH_ERRORS"
                      ? "bg-amber-50 border-amber-200"
                      : "bg-emerald-50 border-emerald-200"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                      <CheckCircle2 className="w-5 h-5 text-[#006a61]" />
                      <span>Billing Run {runResult.runNumber}</span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 font-bold text-[11px] text-slate-800">
                      {runResult.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Generated</div>
                      <div className="text-base font-bold text-[#006a61]">{runResult.generatedBills}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Skipped</div>
                      <div className="text-base font-bold text-slate-700">{runResult.skippedUnits}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Failed</div>
                      <div className="text-base font-bold text-red-600">{runResult.failedUnits}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Total Billed</div>
                      <div className="text-base font-bold text-[#070235]">
                        {formatCurrency(runResult.totalAmount || 0)}
                      </div>
                    </div>
                  </div>

                  {runResult.errorSummary && (
                    <div className="p-2.5 rounded-lg bg-white/80 border border-amber-300 text-[11px] text-amber-900 whitespace-pre-wrap">
                      {runResult.errorSummary}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={handleSafeClose}
                    className="px-5 py-2 rounded-xl bg-[#070235] hover:bg-[#1e1b4b] text-white font-bold"
                  >
                    Done
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
