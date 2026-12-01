"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function ConfirmRecoveryPage() {
  return (
    <Suspense fallback={null}>
      <ConfirmRecoveryPageInner />
    </Suspense>
  );
}

function ConfirmRecoveryPageInner() {
  const t = useTranslations("ConfirmRecoveryPage");
  const tokenHash = useSearchParams().get("token_hash");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const continueRecovery = async () => {
    if (!tokenHash) return;
    setSubmitting(true);
    setError(null);

    // A deliberate click keeps email scanners from spending the token.
    // verifyOtp also works when the email is opened in another browser:
    // it does not need the PKCE verifier from the requester's cookies.
    const { error } = await createClient().auth.verifyOtp({
      token_hash: tokenHash,
      type: "recovery",
    });

    if (error) {
      setError(t("invalidLink"));
      setSubmitting(false);
      return;
    }

    // The browser client wrote the session cookies. A full navigation
    // lets the password page and middleware read the new session.
    window.location.replace("/reset-password");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md border-border bg-card">
        <CardHeader className="text-center">
          <CardTitle className="text-xl text-foreground">{t("title")}</CardTitle>
          <CardDescription className="text-muted-foreground">
            {t("description")}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {(!tokenHash || error) && (
            <p role="alert" className="text-sm text-red-400">
              {error ?? t("invalidLink")}
            </p>
          )}
          {tokenHash && (
            <Button
              type="button"
              disabled={submitting || !!error}
              onClick={continueRecovery}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {submitting ? t("verifying") : t("continue")}
            </Button>
          )}
          <Link href="/forgot-password" className="text-center text-sm text-primary hover:underline">
            {t("requestNewLink")}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
