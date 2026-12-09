import crypto from 'node:crypto';
import { parseAppSecrets } from '@/lib/whatsapp/webhook-signature';

/** One callback token shared by the Page webhook for this Meta app. */
export function leadWebhookVerifyToken(): string | null {
  const secret = parseAppSecrets(process.env.META_APP_SECRET)[0];
  if (!secret) return null;
  return crypto.createHmac('sha256', secret)
    .update('conversaflow-meta-leadgen-webhook-v1').digest('hex');
}
