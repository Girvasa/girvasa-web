import { BillingPeriodResponse } from "@/types/billing";

export interface SuggestedBillingPeriod {
  name: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
}

export interface BillingCollectionInfo {
  isPostpaidNextMonth: boolean;
  serviceMonthLabel: string;
  collectionMonthLabel: string;
  cycleHeadline: string;
  shortLabel: string;
}

function formatUtcDate(year: number, monthZeroIndexed: number, day: number): string {
  return new Date(Date.UTC(year, monthZeroIndexed, day)).toISOString().slice(0, 10);
}

function parseIsoDateParts(
  dateStr?: string | null
): { year: number; month: number; day: number } | null {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatMonthYearUtc(year: number, monthZeroIndexed: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthZeroIndexed, 1)));
}

/**
 * Sorts billing periods with actionable cycles first (OPEN, then UPCOMING, then CLOSED)
 * and newest periodStart first within each status bucket.
 */
export function sortPeriodsForSelection(
  list: BillingPeriodResponse[]
): BillingPeriodResponse[] {
  const rank: Record<string, number> = { OPEN: 0, UPCOMING: 1, CLOSED: 2 };
  return [...list].sort((a, b) => {
    const rDiff = (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
    if (rDiff !== 0) return rDiff;
    return (b.periodStart || "").localeCompare(a.periodStart || "");
  });
}

/**
 * Selects the best period to display on the billing ledger banner:
 * prefers the latest OPEN cycle, falling back to UPCOMING, then CLOSED.
 */
export function selectActiveDisplayPeriod(
  periods: BillingPeriodResponse[]
): BillingPeriodResponse | null {
  const sorted = sortPeriodsForSelection(periods);
  return (
    sorted.find((p) => p.status === "OPEN") ??
    sorted.find((p) => p.status === "UPCOMING") ??
    sorted[0] ??
    null
  );
}

/**
 * Suggests the next postpaid billing period and collection due date.
 * - If no prior periods exist, defaults to the previous completed calendar month
 *   (e.g., in December 2026, suggests November 2026 with due date 2026-12-15).
 * - If prior periods exist, advances to the month immediately after the latest periodEnd.
 * - Default dueDate is the 15th of the collection (following) month per BR-BILL-001e.
 */
export function suggestNextBillingPeriod(
  existing: BillingPeriodResponse[],
  referenceDate: Date = new Date()
): SuggestedBillingPeriod {
  const prevRef = new Date(
    Date.UTC(referenceDate.getFullYear(), referenceDate.getMonth() - 1, 1)
  );
  let targetYear = prevRef.getUTCFullYear();
  let targetMonth = prevRef.getUTCMonth();

  if (existing.length > 0) {
    const latestEnd = existing
      .map((p) => p.periodEnd)
      .filter(Boolean)
      .sort()
      .pop();
    const parts = parseIsoDateParts(latestEnd);
    if (parts) {
      // parts.month is 1-based, so passing it directly as 0-based UTC month advances by 1 month
      const next = new Date(Date.UTC(parts.year, parts.month, 1));
      targetYear = next.getUTCFullYear();
      targetMonth = next.getUTCMonth();
    }
  }

  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const collectionMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 1));

  return {
    name: formatMonthYearUtc(targetYear, targetMonth),
    periodStart: formatUtcDate(targetYear, targetMonth, 1),
    periodEnd: formatUtcDate(targetYear, targetMonth, lastDay),
    dueDate: formatUtcDate(
      collectionMonth.getUTCFullYear(),
      collectionMonth.getUTCMonth(),
      15
    ),
  };
}

/**
 * Derives postpaid collection-month vs billed service-month display labels for a billing period.
 * Under BR-BILL-001e, a period collected after periodEnd shows the current collection month
 * alongside the previous billed service month (e.g., "Collection Cycle: December 2026 (Bill for November 2026)").
 */
export function getBillingCollectionInfo(
  period: Pick<BillingPeriodResponse, "name" | "periodStart" | "periodEnd" | "dueDate">
): BillingCollectionInfo {
  const startParts = parseIsoDateParts(period.periodStart);
  const endParts = parseIsoDateParts(period.periodEnd);
  const dueParts = parseIsoDateParts(period.dueDate);

  const serviceMonthLabel =
    period.name ||
    (startParts ? formatMonthYearUtc(startParts.year, startParts.month - 1) : "Current Cycle");

  // Same-month cycle when dueDate falls on or before the service periodEnd month
  const isSameMonthDue = Boolean(
    dueParts &&
      endParts &&
      (dueParts.year < endParts.year ||
        (dueParts.year === endParts.year && dueParts.month <= endParts.month))
  );

  if (!endParts || isSameMonthDue) {
    return {
      isPostpaidNextMonth: false,
      serviceMonthLabel,
      collectionMonthLabel: serviceMonthLabel,
      cycleHeadline: `Active Cycle: ${serviceMonthLabel}`,
      shortLabel: serviceMonthLabel,
    };
  }

  const collectionStart = new Date(
    Date.UTC(endParts.year, endParts.month - 1, endParts.day + 1)
  );
  const collectionMonthLabel = formatMonthYearUtc(
    collectionStart.getUTCFullYear(),
    collectionStart.getUTCMonth()
  );

  if (collectionMonthLabel.toLowerCase() === serviceMonthLabel.toLowerCase()) {
    return {
      isPostpaidNextMonth: false,
      serviceMonthLabel,
      collectionMonthLabel,
      cycleHeadline: `Active Cycle: ${serviceMonthLabel}`,
      shortLabel: serviceMonthLabel,
    };
  }

  return {
    isPostpaidNextMonth: true,
    serviceMonthLabel,
    collectionMonthLabel,
    cycleHeadline: `Collection Cycle: ${collectionMonthLabel} (Bill for ${serviceMonthLabel})`,
    shortLabel: `${collectionMonthLabel} (For ${serviceMonthLabel})`,
  };
}
