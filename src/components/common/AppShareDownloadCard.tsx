"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  Share2,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { endpoints } from "@/lib/api/endpoints";
import { AppDistributionMetadata } from "@/types/appDistribution";
import { buildQrSvgPath, generateQrMatrix } from "@/lib/utils/qrCode";

export interface AppShareDownloadCardProps {
  societyName?: string | null;
  environment?: "dev" | "prod";
  compact?: boolean;
  initialMetadata?: AppDistributionMetadata | null;
  showDownloadRouteLink?: boolean;
}

export function formatApkSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "~20.7 MB";
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function AppShareDownloadCard({
  societyName,
  environment = "dev",
  compact = false,
  initialMetadata = null,
  showDownloadRouteLink = true,
}: AppShareDownloadCardProps) {
  const [metadata, setMetadata] = useState<AppDistributionMetadata | null>(initialMetadata);
  const [isLoading, setIsLoading] = useState(!initialMetadata);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [origin, setOrigin] = useState("https://girvasa.io");
  const [isIosDevice, setIsIosDevice] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      if (window.location?.origin) {
        setOrigin(window.location.origin);
      }
      if (typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent || "")) {
        setIsIosDevice(true);
      }
    }
  }, []);

  useEffect(() => {
    if (initialMetadata) {
      setMetadata(initialMetadata);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    endpoints.appDistribution
      .getLatest(environment)
      .then((res) => {
        if (!cancelled) {
          setMetadata(res);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMetadata({
            environment,
            available: false,
            appName: environment === "prod" ? "Girvasa" : "Girvasa Dev",
            fileName: environment === "prod" ? "Girvasa.apk" : "Girvasa_dev.apk",
            versionName: "1.0.0",
            statusMessage: "Could not reach distribution service. Refresh or try again shortly.",
          });
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [environment, initialMetadata]);

  const shareUrl = useMemo(() => {
    const params = new URLSearchParams();
    params.set("env", environment);
    if (societyName && societyName.trim()) {
      params.set("society", societyName.trim());
    }
    return `${origin}/download?${params.toString()}`;
  }, [origin, environment, societyName]);

  const qrMatrix = useMemo(() => generateQrMatrix(shareUrl), [shareUrl]);
  const qrPath = useMemo(() => buildQrSvgPath(qrMatrix), [qrMatrix]);

  const handleCopy = async (label: string, value: string) => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 2200);
    } catch {
      // Clipboard blocked in non-HTTPS test contexts
    }
  };

  const resolvedIosUrl = metadata?.iosInstallUrl || metadata?.appStoreUrl || null;
  const iosVersionBadge = metadata?.iosVersionName
      ? `v${metadata.iosVersionName}${metadata?.iosBuildNumber ? ` #${metadata.iosBuildNumber}` : ""}`
      : null;
  const isAppStoreIos =
    metadata?.iosDistributionType === "appstore" ||
    (!!metadata?.appStoreUrl && !metadata?.iosInstallUrl);

  const iosQr = useMemo(() => {
    if (!resolvedIosUrl) return null;
    try {
      const matrix = generateQrMatrix(resolvedIosUrl);
      return { size: matrix.length, path: buildQrSvgPath(matrix) };
    } catch {
      return null;
    }
  }, [resolvedIosUrl]);

  const whatsappUrl = useMemo(() => {
    const societyLabel = societyName?.trim() || "your housing society";
    const fileLabel = metadata?.fileName || "Girvasa_dev.apk";
    const platformHint = resolvedIosUrl
      ? `Android (${fileLabel}) or iPhone (Safari)`
      : fileLabel;
    const text = `Welcome to ${societyLabel} on Girvasa! Download the mobile app (${platformHint}) here: ${shareUrl} and sign in using your registered mobile number & OTP.`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [societyName, metadata?.fileName, resolvedIosUrl, shareUrl]);

  const fileName = metadata?.fileName || (environment === "prod" ? "Girvasa.apk" : "Girvasa_dev.apk");

  return (
    <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-[#f2f3ff] via-white to-[#ecfdf5] p-5 text-left shadow-sm">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-3 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#070235] text-white text-[10px] font-bold uppercase tracking-wider">
              <Smartphone className="w-3.5 h-3.5" />
              <span>{resolvedIosUrl ? "Android & iOS Mobile App" : "Android Mobile App"}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
              <span>{fileName}</span>
              <span>•</span>
              <span>
                v{metadata?.versionName || "1.0.0"}
                {metadata?.buildNumber ? ` #${metadata.buildNumber}` : ""}
              </span>
              {metadata?.sizeBytes ? <span>• {formatApkSize(metadata.sizeBytes)}</span> : null}
            </span>
            {resolvedIosUrl && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-900 text-[10px] font-bold">
                <span>{isAppStoreIos ? "iOS App Store" : "iOS Safari (Ad Hoc)"}</span>
                {iosVersionBadge ? <span>• {iosVersionBadge}</span> : null}
              </span>
            )}
          </div>

          <div>
            <h3 className="text-base font-extrabold text-[#070235]">
              Download &amp; Share {fileName}
              {resolvedIosUrl ? " & iOS App" : ""}
            </h3>
            <p className="text-xs text-slate-600 mt-1 max-w-2xl">
              {societyName
                ? `Your society (${societyName}) is live! Download ${fileName}${resolvedIosUrl ? " or install on iPhone via Safari" : ""} and share this invite link or QR code with residents, committee members, and security guards.`
                : `Download ${fileName}${resolvedIosUrl ? " for Android or install on iPhone via Safari" : " on Android phones"} and share the invite link or QR code with society members and security guards.`}
            </p>
          </div>

          {isLoading ? (
            <div className="text-xs text-slate-500 py-1">Checking latest Android &amp; iOS release metadata...</div>
          ) : (metadata?.available && metadata.downloadUrl) || resolvedIosUrl ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                {metadata?.available && metadata.downloadUrl && (
                  <a
                    href={metadata.downloadUrl}
                    download={fileName}
                    className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-[#006a61] hover:bg-[#00554e] text-white text-xs font-bold shadow-sm transition-all"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      Download {fileName} ({formatApkSize(metadata.sizeBytes)})
                    </span>
                  </a>
                )}

                {resolvedIosUrl && (
                  <a
                    href={resolvedIosUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-2 px-4 h-10 rounded-xl text-xs font-bold shadow-sm transition-all ${isIosDevice
                      ? "bg-[#070235] hover:bg-[#110a52] text-white ring-2 ring-[#006a61]"
                      : "bg-[#070235] hover:bg-[#110a52] text-white"
                      }`}
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>
                      {isAppStoreIos ? "Download on App Store" : "Install on iPhone (Safari)"}
                      {iosVersionBadge ? ` (${iosVersionBadge})` : ""}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                  </a>
                )}

                {metadata?.armeabiV7aDownloadUrl && (
                  <a
                    href={metadata.armeabiV7aDownloadUrl}
                    download={metadata.armeabiV7aFileName || "Girvasa_dev_armeabi-v7a.apk"}
                    className="inline-flex items-center gap-1.5 px-3 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      32-bit Android ({formatApkSize(metadata.armeabiV7aSizeBytes)})
                    </span>
                  </a>
                )}
              </div>

              {!resolvedIosUrl && (
                <p className="text-[11px] text-slate-500">
                  iPhone install link is not published yet — once an iOS Ad Hoc / Store build is published, iPhone Safari installation appears here automatically.
                </p>
              )}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <div className="font-bold">Direct APK CDN URL Not Configured Yet</div>
              <p className="text-[11px] text-amber-800">
                {metadata?.statusMessage ||
                  "Publish Girvasa_dev.apk via Mobile CI (APP_DIST_S3_*) and set APP_DISTRIBUTION_PUBLIC_BASE_URL on Backend to activate 1-click APK downloads."}
              </p>
            </div>
          )}

          {metadata?.sha256 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
              <ShieldCheck className="w-3.5 h-3.5 text-[#006a61]" />
              <span className="font-semibold">SHA-256:</span>
              <code className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[10px]">
                {metadata.sha256.slice(0, 16)}...{metadata.sha256.slice(-8)}
              </code>
              <button
                type="button"
                onClick={() => handleCopy("sha256", metadata.sha256 || "")}
                className="text-[#006a61] hover:underline font-semibold inline-flex items-center gap-1"
              >
                {copiedField === "sha256" ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Checksum</span>
                  </>
                )}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleCopy("shareLink", shareUrl)}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold shadow-sm transition-all"
            >
              {copiedField === "shareLink" ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Share Link Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copy Share Link</span>
                </>
              )}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold shadow-sm transition-all"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share on WhatsApp</span>
            </a>

            {showDownloadRouteLink && (
              <Link
                href={`/download?env=${environment}${societyName ? `&society=${encodeURIComponent(societyName)}` : ""}`}
                className="inline-flex items-center gap-1 px-3 h-9 rounded-xl text-[#070235] hover:bg-slate-100 text-xs font-semibold transition-colors"
              >
                <span>Open Download Page</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>

          {/* Scannable QR Codes for Android & iOS Sharing */}
          <div className="flex flex-wrap items-stretch gap-3 shrink-0 self-start lg:self-center">
            <div className="flex flex-col items-center justify-center bg-white border border-slate-200 rounded-2xl p-3.5">
              <svg
                role="img"
                aria-label={`QR code to download ${fileName}`}
                width={compact ? 104 : 124}
                height={compact ? 104 : 124}
                viewBox={`-2 -2 ${qrMatrix.length + 4} ${qrMatrix.length + 4}`}
                shapeRendering="crispEdges"
                className="bg-white rounded-lg"
              >
                <rect
                  x={-2}
                  y={-2}
                  width={qrMatrix.length + 4}
                  height={qrMatrix.length + 4}
                  fill="#ffffff"
                />
                <path d={qrPath} fill="#070235" />
              </svg>
              <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-slate-600">
                <QrCode className="w-3 h-3 text-[#006a61]" />
                <span>{resolvedIosUrl ? "Scan on Android or iPhone" : "Scan to Download APK"}</span>
              </span>
            </div>

            {iosQr && resolvedIosUrl ? (
              <div className="flex flex-col items-center justify-center bg-white border border-indigo-200 rounded-2xl p-3.5">
                <svg
                  role="img"
                  aria-label={`QR code to install iOS build${iosVersionBadge ? ` (${iosVersionBadge})` : ""}`}
                  width={compact ? 104 : 124}
                  height={compact ? 104 : 124}
                  viewBox={`-2 -2 ${iosQr.size + 4} ${iosQr.size + 4}`}
                  shapeRendering="crispEdges"
                  className="bg-white rounded-lg"
                >
                  <rect
                    x={-2}
                    y={-2}
                    width={iosQr.size + 4}
                    height={iosQr.size + 4}
                    fill="#ffffff"
                  />
                  <path d={iosQr.path} fill="#070235" />
                </svg>
                <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-[#070235]">
                  <QrCode className="w-3 h-3 text-indigo-600" />
                  <span>
                    {isAppStoreIos ? "iOS App Store QR" : "iOS Build QR (Safari)"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy("iosLink", resolvedIosUrl)}
                  className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-700 hover:underline"
                >
                  {copiedField === "iosLink" ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span>iOS Link Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy iOS Link</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div
                className="flex flex-col items-center justify-center bg-slate-50/80 border border-dashed border-slate-300 rounded-2xl p-3.5 text-center"
                style={{ width: compact ? 132 : 152 }}
              >
                <div
                  className="flex items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white/70"
                  style={{ width: compact ? 88 : 104, height: compact ? 88 : 104 }}
                >
                  <QrCode className="w-8 h-8 text-slate-400" />
                </div>
                <span className="mt-2 text-[10px] font-bold text-slate-600">
                  iOS Build QR Pending
                </span>
                <span className="mt-0.5 text-[9px] text-slate-500 leading-tight">
                  Auto-activates when first iOS build is published
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
      );
}

