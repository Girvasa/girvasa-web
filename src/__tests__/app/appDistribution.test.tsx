import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { generateQrMatrix, buildQrSvgPath } from "@/lib/utils/qrCode";
import { AppShareDownloadCard, formatApkSize } from "@/components/common/AppShareDownloadCard";
import DownloadAppPage from "@/app/download/page";
import OnboardingWizardPage from "@/app/(dashboard)/onboarding/page";
import { endpoints } from "@/lib/api/endpoints";
import type { AppDistributionMetadata } from "@/types/appDistribution";

const mockSearchParams = new URLSearchParams("society=Emerald+Heights&env=dev");
const mockRouterPush = vi.fn();
const mockRouterReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useSearchParams: () => mockSearchParams,
  useRouter: () => ({
    push: mockRouterPush,
    replace: mockRouterReplace,
    prefetch: vi.fn(),
  }),
}));

const AVAILABLE_METADATA: AppDistributionMetadata = {
  environment: "dev",
  available: true,
  appName: "Girvasa Dev",
  fileName: "Girvasa_dev.apk",
  versionName: "1.0.0",
  buildNumber: "42",
  sizeBytes: 21705523, // ~20.7 MB
  sha256: "a1b2c3d4e5f60718293a4b5c6d7e8f9011223344556677889900aabbccddeeff",
  downloadUrl: "https://downloads.girvasa.io/releases/dev/latest/Girvasa_dev.apk",
  armeabiV7aFileName: "Girvasa_dev_armeabi-v7a.apk",
  armeabiV7aDownloadUrl: "https://downloads.girvasa.io/releases/dev/latest/Girvasa_dev_armeabi-v7a.apk",
  armeabiV7aSizeBytes: 19188940, // ~18.3 MB
  armeabiV7aSha256: "ffeeddccbbaa0099887766554433221109f8e7d6c5b4a39281706f5e4d3c2b1a",
  publishedAt: "2026-12-04T12:00:00Z",
};

describe("Mobile App Distribution, QR Code & Post-Registration Sharing", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockRouterPush.mockReset();
    mockRouterReplace.mockReset();

    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  it("generates a valid ISO-18004 QR matrix with finder patterns and compact SVG path", () => {
    const matrix = generateQrMatrix("https://girvasa.io/download?env=dev&society=Emerald+Heights");
    const size = matrix.length;

    expect(size).toBeGreaterThanOrEqual(29);
    expect((size - 17) % 4).toBe(0);
    expect(matrix.every((row) => row.length === size)).toBe(true);

    // Top-left 7x7 finder outer border must be solid dark modules
    for (let i = 0; i < 7; i++) {
      expect(matrix[0][i]).toBe(true);
      expect(matrix[6][i]).toBe(true);
      expect(matrix[i][0]).toBe(true);
      expect(matrix[i][6]).toBe(true);
    }

    const svgPath = buildQrSvgPath(matrix);
    expect(svgPath.startsWith("M")).toBe(true);
    expect(svgPath).toContain("h1v1h-1z");
  });

  it("formats APK sizes cleanly with MB fallback", () => {
    expect(formatApkSize(null)).toBe("~20.7 MB");
    expect(formatApkSize(0)).toBe("~20.7 MB");
    expect(formatApkSize(21705523)).toBe("20.7 MB");
  });

  it("renders direct APK downloads, SHA-256 copy, WhatsApp invite, and scannable QR code when CDN metadata is available", async () => {
    vi.spyOn(endpoints.appDistribution, "getLatest").mockResolvedValue(AVAILABLE_METADATA);

    render(<AppShareDownloadCard societyName="Emerald Heights" environment="dev" />);

    await waitFor(() => {
      expect(screen.getByText(/Download Girvasa_dev\.apk \(20\.7 MB\)/i)).toBeInTheDocument();
    });

    const primaryLink = screen.getByRole("link", { name: /Download Girvasa_dev\.apk/i });
    expect(primaryLink).toHaveAttribute("href", AVAILABLE_METADATA.downloadUrl);
    expect(primaryLink).toHaveAttribute("download", "Girvasa_dev.apk");

    const arm32Link = screen.getByRole("link", { name: /32-bit Android \(18\.3 MB\)/i });
    expect(arm32Link).toHaveAttribute("href", AVAILABLE_METADATA.armeabiV7aDownloadUrl);

    const whatsappLink = screen.getByRole("link", { name: /Share on WhatsApp/i });
    expect(whatsappLink.getAttribute("href")).toContain("https://wa.me/?text=");
    expect(whatsappLink.getAttribute("href")).toContain(encodeURIComponent("Emerald Heights"));

    expect(screen.getByRole("img", { name: /QR code to download Girvasa_dev\.apk/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Copy Checksum/i }));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(AVAILABLE_METADATA.sha256);
    });

    fireEvent.click(screen.getByRole("button", { name: /Copy Share Link/i }));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining("/download?env=dev&society=Emerald+Heights")
      );
    });

    expect(screen.queryByText(/iOS Build QR Pending/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/iPhone install link is not published yet/i)).not.toBeInTheDocument();
  });

  it("renders developer release notes when provided on distribution metadata", async () => {
    vi.spyOn(endpoints.appDistribution, "getLatest").mockResolvedValue({
      ...AVAILABLE_METADATA,
      releaseNotes: "- Faster gate intercom audio\n- Added UPI receipt sharing",
    });

    render(<AppShareDownloadCard societyName="Emerald Heights" environment="dev" />);

    expect(await screen.findByText(/What's New in v1\.0\.0/i)).toBeInTheDocument();
    expect(screen.getByText(/Faster gate intercom audio/i)).toBeInTheDocument();
  });

  it("renders clear unconfigured guidance when CDN distribution metadata is unavailable", async () => {
    vi.spyOn(endpoints.appDistribution, "getLatest").mockResolvedValue({
      environment: "dev",
      available: false,
      appName: "Girvasa Dev",
      fileName: "Girvasa_dev.apk",
      versionName: "1.0.0",
      statusMessage: "Mobile release CDN base URL not configured yet.",
    });

    render(<AppShareDownloadCard societyName="Sunset Towers" environment="dev" />);

    await waitFor(() => {
      expect(screen.getByText("Direct APK CDN URL Not Configured Yet")).toBeInTheDocument();
    });
    expect(screen.getByText("Mobile release CDN base URL not configured yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Copy Share Link/i })).toBeInTheDocument();
  });

  it("renders the public /download page with invited society banner and installation guide", async () => {
    const spy = vi.spyOn(endpoints.appDistribution, "getLatest").mockResolvedValue(AVAILABLE_METADATA);

    render(<DownloadAppPage />);

    expect(screen.getByText("Invited by Emerald Heights")).toBeInTheDocument();
    expect(screen.getByText("Get the Girvasa Mobile App")).toBeInTheDocument();
    expect(screen.getByText(/Android Installation Guide/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith("dev");
      expect(screen.getByText(/Download Girvasa_dev\.apk \(20\.7 MB\)/i)).toBeInTheDocument();
    });
  });

  it("embeds AppShareDownloadCard inside OnboardingWizardPage Step 4 after society setup", async () => {
    vi.spyOn(endpoints.subscription, "getOnboardingProgress").mockResolvedValue({
      societyId: "soc-1",
      societyName: "Green Valley CHS",
      onboardingStatus: "WIZARD_STEP_4",
      completed: false,
      totalBuildings: 2,
      totalUnits: 48,
      trialEndsAt: "2026-12-18T00:00:00Z",
    } as any);
    vi.spyOn(endpoints.structure, "getBuildings").mockResolvedValue([
      { id: "b-1", name: "Tower A", code: "A", totalFloors: 7 } as any,
      { id: "b-2", name: "Tower B", code: "B", totalFloors: 7 } as any,
    ]);
    vi.spyOn(endpoints.appDistribution, "getLatest").mockResolvedValue(AVAILABLE_METADATA);

    render(<OnboardingWizardPage />);

    await waitFor(() => {
      expect(screen.getByText("Setup Complete! Ready to Launch")).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText(/Download & Share Girvasa_dev\.apk/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Your society \(Green Valley CHS\) is live!/i)).toBeInTheDocument();
  });

  it("renders iOS Safari install CTA with live version/build alongside Android APK when iosInstallUrl is present", async () => {
    vi.spyOn(endpoints.appDistribution, "getLatest").mockResolvedValue({
      ...AVAILABLE_METADATA,
      iosInstallUrl: "https://appdistribution.firebase.dev/i/girvasa-pilot",
      iosDistributionType: "adhoc-firebase",
      iosVersionName: "1.0.2",
      iosBuildNumber: "58",
      iosPublishedAt: "2026-12-07T18:00:00Z",
    });

    render(<AppShareDownloadCard societyName="Emerald Heights" environment="dev" />);

    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: /Install on iPhone \(Safari\) \(v1\.0\.2 #58\)/i })
      ).toBeInTheDocument();
    });

    const iosLink = screen.getByRole("link", {
      name: /Install on iPhone \(Safari\) \(v1\.0\.2 #58\)/i,
    });
    expect(iosLink).toHaveAttribute(
      "href",
      "https://appdistribution.firebase.dev/i/girvasa-pilot"
    );
    expect(iosLink).toHaveAttribute("target", "_blank");
    expect(screen.getByText("Scan on Android or iPhone")).toBeInTheDocument();

    const whatsappLink = screen.getByRole("link", { name: /Share on WhatsApp/i });
    expect(whatsappLink.getAttribute("href")).toContain(encodeURIComponent("iPhone"));

    expect(
      screen.getByRole("img", { name: /QR code to install iOS build \(v1\.0\.2 #58\)/i })
    ).toBeInTheDocument();
    expect(screen.getByText("iOS Build QR (Safari)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Copy iOS Link/i }));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        "https://appdistribution.firebase.dev/i/girvasa-pilot"
      );
    });
  });
});

