"use client";

import { useState } from "react";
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

function AdGraphic({ imageUrl, videoUrl, label }: { imageUrl: string | null; videoUrl: string | null; label: string }) {
  const [imageFailed, setImageFailed] = useState(false);
  if (imageUrl && !imageFailed) {
    return (
      // The referral URL comes from Meta at runtime, outside Next's fixed image hosts.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl}
        alt={label}
        className="h-24 w-24 shrink-0 rounded-lg border border-border object-cover sm:h-32 sm:w-32"
        onError={() => setImageFailed(true)}
      />
    );
  }
  if (videoUrl) {
    return <video src={videoUrl} controls preload="metadata" aria-label={label} className="h-24 w-24 shrink-0 rounded-lg border border-border object-cover sm:h-32 sm:w-32" />;
  }
  return null;
}

export function AdReferralCard({ referral }: { referral: WhatsAppAdReferral }) {
  const t = useTranslations("Inbox.messageThread");
  const url = safeMetaUrl(referral.source_url);
  const imageUrl = safeMetaUrl(referral.image_url) ?? safeMetaUrl(referral.thumbnail_url);
  const videoUrl = referral.media_type === "video" ? safeMetaUrl(referral.video_url) : null;
  const isPost = referral.source_type === "post";

  return (
    <aside className="mb-4 rounded-xl border border-primary/30 bg-card/95 p-3 text-sm shadow-sm" aria-label={isPost ? t("sourcePost") : t("sourceAd")}>
      <div className="flex items-start gap-3">
        {(imageUrl || videoUrl) && <AdGraphic key={`${imageUrl ?? ""}:${videoUrl ?? ""}`} imageUrl={imageUrl} videoUrl={videoUrl} label={referral.headline || t("adGraphic")} />}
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
