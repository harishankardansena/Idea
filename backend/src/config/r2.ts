import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from './env';

const hasR2Config = Boolean(
  env.R2_ACCESS_KEY_ID &&
    env.R2_SECRET_ACCESS_KEY &&
    (env.R2_ENDPOINT || env.R2_ACCOUNT_ID),
);

const resolvedEndpoint =
  env.R2_ENDPOINT ??
  (env.R2_ACCOUNT_ID ? `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : undefined);

const s3Client = hasR2Config
  ? new S3Client({
      region: 'auto',
      endpoint: resolvedEndpoint,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID!,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
      },
    })
  : null;

export function isR2Configured(): boolean {
  return s3Client !== null;
}

export async function createPresignedUploadUrl(params: {
  objectKey: string;
  contentType?: string;
  expiresInSeconds?: number;
}): Promise<{ uploadUrl: string; objectKey: string; isMock: boolean }> {
  const { objectKey, contentType = 'application/octet-stream', expiresInSeconds = 900 } = params;

  if (!s3Client) {
    return {
      uploadUrl: `http://localhost:${env.PORT}/mock-r2/upload/${encodeURIComponent(objectKey)}`,
      objectKey,
      isMock: true,
    };
  }

  const command = new PutObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: objectKey,
    ContentType: contentType,
  });

  const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
  return { uploadUrl, objectKey, isMock: false };
}

export async function createPresignedDownloadUrl(params: {
  objectKey: string;
  expiresInSeconds?: number;
}): Promise<{ downloadUrl: string; objectKey: string; isMock: boolean }> {
  const { objectKey, expiresInSeconds = 900 } = params;

  if (!s3Client) {
    return {
      downloadUrl: `http://localhost:${env.PORT}/mock-r2/files/${encodeURIComponent(objectKey)}`,
      objectKey,
      isMock: true,
    };
  }

  if (env.R2_PUBLIC_URL) {
    const base = env.R2_PUBLIC_URL.replace(/\/$/, '');
    return {
      downloadUrl: `${base}/${objectKey}`,
      objectKey,
      isMock: false,
    };
  }

  const command = new GetObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: objectKey,
  });

  const downloadUrl = await getSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
  return { downloadUrl, objectKey, isMock: false };
}
