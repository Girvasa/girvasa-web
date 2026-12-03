import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AuthProvider } from "@/lib/auth/AuthContext";
import { endpoints } from "@/lib/api/endpoints";
import { tokenStorage } from "@/lib/auth/tokenStorage";
import ProfilePage from "@/app/(dashboard)/profile/page";
import { UserProfileMenu } from "@/components/layout/UserProfileMenu";

vi.mock("@/lib/tenant/TenantContext", () => ({
  useTenant: () => ({
    currentSociety: {
      societyId: "soc-1",
      societyName: "Emerald Heights CHS",
      roles: ["SOCIETY_ADMIN"],
      permissions: ["member.view"],
    },
  }),
}));

describe("Web ProfilePage Edit Profile & Profile Photo Flow", () => {
  beforeEach(() => {
    tokenStorage.clearTokens();
    tokenStorage.clearActiveSocietyId();
    vi.restoreAllMocks();
    if (!URL.createObjectURL) {
      Object.defineProperty(URL, "createObjectURL", {
        writable: true,
        value: vi.fn(() => "blob:mock-preview-url"),
      });
    } else {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-preview-url");
    }
    if (!URL.revokeObjectURL) {
      Object.defineProperty(URL, "revokeObjectURL", {
        writable: true,
        value: vi.fn(),
      });
    } else {
      vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    }
  });

  it("shows local preview first, validates type/size, cancels cleanly, and uploads/removes on Save Changes", async () => {
    tokenStorage.setAccessToken("web-jwt-token");
    vi.spyOn(endpoints.auth, "getCurrentUser").mockResolvedValue({
      id: "usr-1",
      mobileNumber: "+919876543210",
      phoneVerified: true,
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      profileImageKey: null,
      status: "ACTIVE",
      createdAt: "2026-10-01T00:00:00Z",
    });

    const uploadSpy = vi.spyOn(endpoints.auth, "uploadProfilePhoto").mockResolvedValue({
      id: "usr-1",
      mobileNumber: "+919876543210",
      phoneVerified: true,
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      profileImageKey: "users/usr-1/avatar/photo-1.bin",
      status: "ACTIVE",
      createdAt: "2026-10-01T00:00:00Z",
    });
    const updateSpy = vi.spyOn(endpoints.auth, "updateProfile").mockResolvedValue({
      id: "usr-1",
      mobileNumber: "+919876543210",
      phoneVerified: true,
      fullName: "Aarav K. Sharma",
      email: "aarav@example.com",
      profileImageKey: "users/usr-1/avatar/photo-1.bin",
      status: "ACTIVE",
      createdAt: "2026-10-01T00:00:00Z",
    });
    const deleteSpy = vi.spyOn(endpoints.auth, "deleteProfilePhoto").mockResolvedValue({
      id: "usr-1",
      mobileNumber: "+919876543210",
      phoneVerified: true,
      fullName: "Aarav K. Sharma",
      email: "aarav@example.com",
      profileImageKey: null,
      status: "ACTIVE",
      createdAt: "2026-10-01T00:00:00Z",
    });
    vi.spyOn(endpoints.auth, "getProfilePhotoBlob").mockResolvedValue(
      new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" })
    );

    render(
      <AuthProvider>
        <ProfilePage />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByText("Aarav Sharma")).toBeInTheDocument());

    // Open Edit Profile modal
    fireEvent.click(screen.getByRole("button", { name: /Edit Profile/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    const fileInput = screen.getByLabelText(/Select profile photo/i);

    // 1. Reject unsupported file type client-side without calling backend
    const badFile = new File(["%PDF-1.4"], "doc.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/Unsupported file format/i);
    expect(uploadSpy).not.toHaveBeenCalled();

    // 2. Reject oversized file (>2 MB) client-side without calling backend
    const bigFile = new File([new Uint8Array(2 * 1024 * 1024 + 5)], "big.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/2 MB or smaller/i);
    expect(uploadSpy).not.toHaveBeenCalled();

    // 3. Valid PNG shows local preview immediately without uploading yet
    const validPng = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "avatar.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [validPng] } });
    expect(screen.getByAltText("Profile photo preview")).toHaveAttribute(
      "src",
      "blob:mock-preview-url"
    );
    expect(uploadSpy).not.toHaveBeenCalled();

    // 4. Cancel discards local selection with zero API calls
    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/i }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(uploadSpy).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();

    // 5. Stage PNG + name edit and Save Changes -> calls uploadProfilePhoto & updateProfile once
    fireEvent.click(screen.getByRole("button", { name: /Edit Profile/i }));
    fireEvent.change(screen.getByLabelText(/Select profile photo/i), {
      target: { files: [validPng] },
    });
    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "Aarav K. Sharma" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => expect(uploadSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith({
      fullName: "Aarav K. Sharma",
      email: "aarav@example.com",
    }));
    await waitFor(() =>
      expect(screen.getByText(/Profile updated successfully/i)).toBeInTheDocument()
    );

    // 6. Open modal again -> Remove Photo -> Save Changes calls deleteProfilePhoto
    fireEvent.click(screen.getByRole("button", { name: /Edit Profile/i }));
    fireEvent.click(screen.getByRole("button", { name: /Remove Photo/i }));
    expect(screen.queryByAltText("Profile photo preview")).not.toBeInTheDocument();
    expect(deleteSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledTimes(1));
  });

  it("renders profile photo from backend in UserProfileMenu header icon and reverts on removal", async () => {
    tokenStorage.setAccessToken("web-jwt-token");
    vi.spyOn(endpoints.auth, "getCurrentUser").mockResolvedValue({
      id: "usr-1",
      mobileNumber: "+919876543210",
      phoneVerified: true,
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      profileImageKey: "users/usr-1/avatar/mobile-photo.bin",
      status: "ACTIVE",
      createdAt: "2026-10-01T00:00:00Z",
    });
    const getPhotoSpy = vi.spyOn(endpoints.auth, "getProfilePhotoBlob").mockResolvedValue(
      new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" })
    );
    const deleteSpy = vi.spyOn(endpoints.auth, "deleteProfilePhoto").mockResolvedValue({
      id: "usr-1",
      mobileNumber: "+919876543210",
      phoneVerified: true,
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      profileImageKey: null,
      status: "ACTIVE",
      createdAt: "2026-10-01T00:00:00Z",
    });

    render(
      <AuthProvider>
        <UserProfileMenu />
        <ProfilePage />
      </AuthProvider>
    );

    await waitFor(() => expect(getPhotoSpy).toHaveBeenCalled());
    const avatars = await screen.findAllByAltText("Aarav Sharma profile photo");
    expect(avatars.length).toBeGreaterThanOrEqual(2);
    expect(avatars[0]).toHaveAttribute("src", "blob:mock-preview-url");

    // Open Edit Profile -> Remove Photo -> Save Changes clears top-bar header icon too
    fireEvent.click(screen.getByRole("button", { name: /Edit Profile/i }));
    fireEvent.click(screen.getByRole("button", { name: /Remove Photo/i }));
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => expect(deleteSpy).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.queryByAltText("Aarav Sharma profile photo")).not.toBeInTheDocument()
    );
  });
});

