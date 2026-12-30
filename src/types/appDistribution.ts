export type AppReleaseStatus =
  | "AWAITING_BUILD_APPROVAL"
  | "BUILD_REJECTED"
  | "BUILDING"
  | "BUILD_FAILED"
  | "AWAITING_PUBLISH_APPROVAL"
  | "PUBLISH_REJECTED"
  | "PUBLISHED"
  | "SUPERSEDED"
  | "ROLLED_BACK";

export type PlatformArtifactStatus =
  | "PENDING"
  | "BUILDING"
  | "SUCCEEDED"
  | "FAILED"
  | "SKIPPED";

export type AppReleaseUrgency = "OPTIONAL" | "RECOMMENDED" | "MANDATORY";
export type AppReleaseTargetScope = "ALL" | "SOCIETY" | "AUDIENCE";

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
  releaseId?: string | null;
  minSupportedBuildNumber?: number | null;
  updateUrgency?: string | null;
  forceUpdate?: boolean | null;
  releaseNotes?: string | null;
}

export interface AppReleaseItem {
  id: string;
  environment: "dev" | "prod";
  versionName: string;
  buildNumber: number;
  gitSha: string;
  previousGitSha?: string | null;
  branchName: string;
  repository: string;
  status: AppReleaseStatus;
  updateUrgency: AppReleaseUrgency;
  minSupportedBuildNumber?: number | null;
  developerReleaseNotes: string;
  releaseNotes: string;
  commitSummaryJson?: string | null;
  androidEnabled: boolean;
  androidStatus: PlatformArtifactStatus;
  androidArtifactUrl?: string | null;
  androidArmeabiV7aUrl?: string | null;
  androidSha256?: string | null;
  androidArmeabiV7aSha256?: string | null;
  androidSizeBytes?: number | null;
  androidArmeabiV7aSizeBytes?: number | null;
  androidPlayStoreUrl?: string | null;
  androidCiRunId?: string | null;
  androidCiRunUrl?: string | null;
  iosEnabled: boolean;
  iosStatus: PlatformArtifactStatus;
  iosInstallUrl?: string | null;
  iosDistributionType?: string | null;
  iosAppStoreUrl?: string | null;
  iosCiRunId?: string | null;
  iosCiRunUrl?: string | null;
  targetScope: AppReleaseTargetScope;
  targetSocietyId?: string | null;
  targetAudience: string;
  submittedByActor: string;
  submittedAt: string;
  buildApprovedByUserId?: string | null;
  buildApprovedAt?: string | null;
  buildRejectedReason?: string | null;
  buildCompletedAt?: string | null;
  publishedByUserId?: string | null;
  publishedAt?: string | null;
  publishRejectedReason?: string | null;
  rolledBackByUserId?: string | null;
  rolledBackAt?: string | null;
  rollbackReason?: string | null;
  notificationBroadcastId?: string | null;
  notificationDispatchedAt?: string | null;
  outdatedDeviceCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AppReleasePublishResult {
  release: AppReleaseItem;
  inAppNotificationsCreated: number;
  pushTargetedDevices: number;
  pushDeliveredCount: number;
  fcmConfigured: boolean;
}
