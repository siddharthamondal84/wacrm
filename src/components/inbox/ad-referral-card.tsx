"use client";

import { ExternalLink, Megaphone } from "lucide-react";
import { useTranslations } from "next-intl";
import type { WhatsAppAdReferral } from "@/types";

function safeMetaUrl(value?: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export function AdReferralCard({ referral }: { referral: WhatsAppAdReferral }) {
  const t = useTranslations("Inbox.messageThread");
  const url = safeMetaUrl(referral.source_url);
  const isPost = referral.source_type === "post";

  return (
    <aside className="mb-4 rounded-xl border border-primary/30 bg-card/95 p-3 text-sm shadow-sm" aria-label={isPost ? t("sourcePost") : t("sourceAd")}>
      <div className="flex items-start gap-3">
        <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-primary">{isPost ? t("sourcePost") : t("sourceAd")}</p>
          {referral.headline && <p className="mt-1 font-medium text-foreground">{referral.headline}</p>}
          {referral.body && <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-muted-foreground">{referral.body}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {referral.source_id && <span className="text-muted-foreground">{t("adId", { id: referral.source_id })}</span>}
            {url && <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{t("viewAd")}<ExternalLink className="h-3 w-3" /></a>}
          </div>
        </div>
      </div>
    </aside>
  );
}
