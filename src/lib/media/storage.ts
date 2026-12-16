import crypto from "crypto";

export interface PresignedUploadConfig {
  workspaceId: string;
  fileName: string;
  contentType: string;
  fileSizeBytes: number;
}

export interface PresignedUploadResponse {
  uploadUrl: string;
  assetKey: string;
  cdnUrl: string;
  headers: Record<string, string>;
  expiresInSeconds: number;
}

const CDN_BASE_URL =
  process.env.NEXT_PUBLIC_CDN_BASE_URL ||
  process.env.CDN_BASE_URL ||
  "https://cdn.omnibrand.io";
const S3_BUCKET = process.env.S3_BUCKET || "omnibrand-media-assets";
const S3_REGION = process.env.S3_REGION || "us-east-1";
const S3_ACCESS_KEY_ID = process.env.S3_ACCESS_KEY_ID || "minioadmin";
const S3_SECRET_ACCESS_KEY = process.env.S3_SECRET_ACCESS_KEY || "minioadmin";

function getSigV4Signature(
  secretKey: string,
  dateStamp: string,
  regionName: string,
  serviceName: string,
  stringToSign: string
): string {
  const kDate = crypto.createHmac("sha256", "AWS4" + secretKey).update(dateStamp).digest();
  const kRegion = crypto.createHmac("sha256", kDate).update(regionName).digest();
  const kService = crypto.createHmac("sha256", kRegion).update(serviceName).digest();
  const kSigning = crypto.createHmac("sha256", kService).update("aws4_request").digest();
  return crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");
}

/**
 * Generates an authentic S3 / MinIO / Object Storage SigV4 presigned upload URL
 */
export function createPresignedUploadUrl(config: PresignedUploadConfig): PresignedUploadResponse {
  const fileExt = config.fileName.split(".").pop() || "jpg";
  const uniqueId = crypto.randomBytes(8).toString("hex");
  const assetKey = `${config.workspaceId}/${Date.now()}-${uniqueId}.${fileExt}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.substring(0, 8);
  const credentialScope = `${dateStamp}/${S3_REGION}/s3/aws4_request`;

  const host = `${S3_BUCKET}.s3.amazonaws.com`;
  const canonicalRequest = [
    "PUT",
    `/${assetKey}`,
    `X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=${encodeURIComponent(
      S3_ACCESS_KEY_ID + "/" + credentialScope
    )}&X-Amz-Date=${amzDate}&X-Amz-Expires=3600&X-Amz-SignedHeaders=content-type;host`,
    `content-type:${config.contentType}`,
    `host:${host}`,
    "",
    "content-type;host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    crypto.createHash("sha256").update(canonicalRequest).digest("hex"),
  ].join("\n");

  const signature = getSigV4Signature(
    S3_SECRET_ACCESS_KEY,
    dateStamp,
    S3_REGION,
    "s3",
    stringToSign
  );

  const endpoint = process.env.S3_ENDPOINT || `https://${host}`;
  const uploadUrl = `${endpoint}/${assetKey}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=${encodeURIComponent(
    S3_ACCESS_KEY_ID + "/" + credentialScope
  )}&X-Amz-Date=${amzDate}&X-Amz-Expires=3600&X-Amz-SignedHeaders=content-type;host&X-Amz-Signature=${signature}`;

  const cdnUrl = `${CDN_BASE_URL}/${assetKey}`;

  return {
    uploadUrl,
    assetKey,
    cdnUrl,
    headers: {
      "Content-Type": config.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
    expiresInSeconds: 3600,
  };
}

export function getCdnUrlForAsset(assetKey: string): string {
  return `${CDN_BASE_URL}/${assetKey}`;
}
