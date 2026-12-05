import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import LoginPage from "@/app/(auth)/login/page";
import RegisterPage from "@/app/(auth)/register/page";
import { Modal } from "@/components/common/Modal";
import { WebsiteFooter } from "@/components/marketing/WebsiteFooter";
import * as AuthContextModule from "@/lib/auth/AuthContext";
import * as TenantContextModule from "@/lib/tenant/TenantContext";
import { endpoints } from "@/lib/api/endpoints";

vi.mock("next/navigation", () => ({
  usePathname: () => "/login",
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

describe("Mobile Responsiveness Regression Checks", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("LoginPage avoids vertical button collapse (flex-col + flex-1) and keeps header clearance", () => {
    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      needsPinSetup: false,
      user: null,
      checkUser: vi.fn(),
      requestOtp: vi.fn(),
      verifyOtp: vi.fn(),
      loginWithPin: vi.fn(),
      setupPin: vi.fn(),
      resetPinWithOtp: vi.fn(),
      logout: vi.fn(),
      refreshUser: vi.fn(),
    });

    const { container } = render(<LoginPage />);

    const continueBtn = screen.getByRole("button", { name: /continue/i });
    const whatsappBtn = screen.getByRole("button", { name: /whatsapp otp/i });

    expect(continueBtn.className).toContain("h-11");
    expect(continueBtn.className).not.toContain("flex-1");
    expect(whatsappBtn.className).toContain("h-11");
    expect(whatsappBtn.className).not.toContain("flex-1");
    expect(continueBtn.parentElement?.className).toContain("grid-cols-1");
    expect(continueBtn.parentElement?.className).toContain("sm:grid-cols-2");

    const mainEl = container.querySelector("main");
    expect(mainEl?.className).toContain("pt-24");
    expect(mainEl?.className).not.toContain("py-10");

    const phoneInput = screen.getByPlaceholderText(/enter 10-digit mobile number/i);
    expect(phoneInput.parentElement?.className).toContain("min-w-0");

    const stepOneBtn = screen.getByRole("button", { name: /step 1: mobile phone/i });
    const stepDot = stepOneBtn.querySelector("span.rounded-full");
    expect(stepDot?.className).toContain("shrink-0");
  });

  it("RegisterPage wraps header cleanly and prevents flex-1 OTP input overflow", () => {
    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      user: null,
      requestOtp: vi.fn(),
      verifyOtp: vi.fn(),
      logout: vi.fn(),
      refreshUser: vi.fn(),
    });

    vi.spyOn(TenantContextModule, "useTenant").mockReturnValue({
      societies: [],
      currentSociety: null,
      activeSocietyId: null,
      isLoadingTenant: false,
      switchSociety: vi.fn(),
      refreshTenant: vi.fn(),
    });

    vi.spyOn(endpoints.subscription, "getPublicPlans").mockResolvedValue([]);

    const { container } = render(<RegisterPage />);

    const headerEl = container.querySelector("header");
    expect(headerEl?.className).toContain("flex-wrap");

    const mobileInput = screen.getByPlaceholderText(/9876543210/i);
    expect(mobileInput.parentElement?.className).toContain("min-w-0");

    const sendOtpBtn = screen.getByRole("button", { name: /send otp/i });
    expect(sendOtpBtn.className).toContain("shrink-0");

    const submitBtn = screen.getByRole("button", { name: /create society/i });
    expect(submitBtn.className).toContain("min-h-[44px]");
  });

  it("Modal scrolls tall mobile content from top instead of clipping centered header", () => {
    render(
      <Modal isOpen={true} onClose={vi.fn()} title="Long Form Modal">
        <div>Body Content</div>
      </Modal>
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog.className).toContain("items-start");
    expect(dialog.className).toContain("sm:items-center");
    expect(dialog.className).toContain("overflow-y-auto");
  });

  it("WebsiteFooter gives newsletter email input min-w-0 inside flex form", () => {
    render(<WebsiteFooter />);
    const emailInput = screen.getByPlaceholderText(/treasurer@society\.org/i);
    expect(emailInput.className).toContain("min-w-0");
  });
});

