export interface AppDistributionMetadata {
  environment: "dev" | "prod";
  available: boolean;
  appName: string;
  fileName: string;
  versionName: string;
  buildNumber?: string | null;
  sizeBytes?: number | null;
  sha256?: string | null;
  publishedAt?: string | null;
  downloadUrl?: string | null;
  armeabiV7aFileName?: string | null;
  armeabiV7aSizeBytes?: number | null;
  armeabiV7aSha256?: string | null;
  armeabiV7aDownloadUrl?: string | null;
  playStoreUrl?: string | null;
  appStoreUrl?: string | null;
  iosInstallUrl?: string | null;
  iosDistributionType?: string | null;
  iosVersionName?: string | null;
  iosBuildNumber?: string | null;
  iosPublishedAt?: string | null;
  statusMessage?: string | null;
}

