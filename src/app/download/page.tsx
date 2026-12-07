"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Building2, CheckCircle2, ShieldCheck, Smartphone } from "lucide-react";
import { AppShareDownloadCard } from "@/components/common/AppShareDownloadCard";

function DownloadPageContent() {
  const searchParams = useSearchParams();
  const societyName = searchParams.get("society") || "";
  const rawEnv = searchParams.get("env");
  const environment: "dev" | "prod" = rawEnv === "prod" ? "prod" : "dev";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="w-full bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2">
        <Link href="/" className="flex items-center gap-2 text-[#070235] font-extrabold text-base">
          <Building2 className="w-5 h-5 text-[#006a61] shrink-0" />
          <span>Girvasa Society OS</span>
        </Link>

        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#070235] whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>Admin &amp; Accountant Portal</span>
        </Link>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="text-center space-y-2">
          {societyName && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#006a61] text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Invited by {societyName}</span>
            </div>
          )}
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#070235]">
            Get the Girvasa Mobile App
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 max-w-xl mx-auto">
            Unified app for Society Admins, Committee Members, Accountants, Security Guards, and Residents — pay maintenance dues, approve gate visitors, and track society notices.
          </p>
        </div>

        <AppShareDownloadCard
          societyName={societyName || null}
          environment={environment}
          showDownloadRouteLink={false}
        />

        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#006a61]" />
            <h2 className="text-sm font-bold text-[#070235]">
              Android Installation Guide ({environment === "prod" ? "Girvasa" : "Girvasa_dev.apk"})
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <div className="font-bold text-[#070235]">1. Download APK</div>
              <p className="text-slate-600">
                Tap <strong>Download Girvasa_dev.apk</strong> above (~20.7 MB for modern 64-bit phones; use 32-bit link for older devices).
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <div className="font-bold text-[#070235]">2. Allow App Install</div>
              <p className="text-slate-600">
                Open the downloaded file and allow <strong>Install unknown apps</strong> for Chrome / Files if Android prompts you.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <div className="font-bold text-[#070235]">3. Sign In with OTP</div>
              <p className="text-slate-600">
                Open <strong>Girvasa Dev</strong>, enter your registered mobile number, and verify with OTP to access your society.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-[#006a61] shrink-0" />
            <span>
              Signed directly by Girvasa CI. Verify the SHA-256 checksum above before installing outside the Play Store.
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#070235]" />
            <h2 className="text-sm font-bold text-[#070235]">
              iPhone / iOS Installation Guide (Safari &amp; Firebase App Distribution)
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <div className="font-bold text-[#070235]">1. Open in Safari</div>
              <p className="text-slate-600">
                Tap <strong>Install on iPhone (Safari)</strong> above to open your society&apos;s latest verified iOS build in Safari (zero App Store sign-in needed).
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <div className="font-bold text-[#070235]">2. Register iPhone (First Time)</div>
              <p className="text-slate-600">
                Sign in with your invited email and accept the Ad Hoc device profile if prompted so your society admin can include your iPhone UDID.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <div className="font-bold text-[#070235]">3. Tap Download &amp; Launch</div>
              <p className="text-slate-600">
                Install <strong>{environment === "prod" ? "Girvasa" : "Girvasa Dev"}</strong> over-the-air directly to your Home Screen and verify with Mobile OTP.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-[#070235] shrink-0" />
            <span>
              Always points to the newest published Android &amp; iOS builds. Ad Hoc iOS builds require tester device registration (Apple limit: 100 devices/year).
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function DownloadAppPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-xs text-slate-500">
          Loading Girvasa Mobile download page...
        </div>
      }
    >
      <DownloadPageContent />
    </Suspense>
  );
}

