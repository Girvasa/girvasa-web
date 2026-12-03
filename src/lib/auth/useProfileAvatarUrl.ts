"use client";

import { useEffect, useState } from "react";
import { endpoints } from "@/lib/api/endpoints";

/**
 * Fetches and caches an object URL for the authenticated user's profile photo
 * keyed on `profileImageKey`, revoking previous blob URLs on update/unmount.
 */
export function useProfileAvatarUrl(profileImageKey?: string | null): string | null {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrlToRevoke: string | null = null;

    if (!profileImageKey) {
      setAvatarUrl((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    endpoints.auth
      .getProfilePhotoBlob()
      .then((blob) => {
        if (!active || !blob || blob.size === 0) return;
        objectUrlToRevoke = URL.createObjectURL(blob);
        setAvatarUrl((prev) => {
          if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
          return objectUrlToRevoke;
        });
      })
      .catch(() => {
        if (!active) return;
        setAvatarUrl((prev) => {
          if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
          return null;
        });
      });

    return () => {
      active = false;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [profileImageKey]);

  return avatarUrl;
}

