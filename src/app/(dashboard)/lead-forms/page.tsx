"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, RefreshCw, ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCan } from "@/hooks/use-can";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Field = { name: string; values: string[] };
type Submission = {
  id: string; page_id: string; leadgen_id: string; form_name: string | null;
  form_id: string | null; ad_id: string | null; contact_id: string | null;
  field_data: Field[]; submitted_at: string;
};
type Page = { page_id: string; page_name: string; subscribed_at: string | null };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function answer(fields: Field[], name: string): string {
  return fields.find((field) => field.name.toLowerCase() === name)?.values.join(", ") || "";
}

export default function LeadFormsPage() {
  const { accountId } = useAuth();
  const canManage = useCan("edit-settings");
  const [pages, setPages] = useState<Page[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [verifyToken, setVerifyToken] = useState<string | null>(null);
  const [pageId, setPageId] = useState("");
  const [pageToken, setPageToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accountId) return;
    try {
      const [connection, rows] = await Promise.all([
        api<{ pages: Page[]; webhookUrl: string; verifyToken: string | null }>("/api/meta-leads/pages"),
        createClient().from("meta_lead_submissions").select("id,page_id,leadgen_id,form_name,form_id,ad_id,contact_id,field_data,submitted_at", { count: "exact" })
          .eq("account_id", accountId).order("submitted_at", { ascending: false }).range(0, 99),
      ]);
      if (rows.error) throw rows.error;
      setPages(connection.pages);
      setWebhookUrl(connection.webhookUrl);
      setVerifyToken(connection.verifyToken);
      setSubmissions((rows.data ?? []) as Submission[]);
      setTotal(rows.count ?? 0);
      setError(null);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load lead forms."); }
  }, [accountId]);

  async function loadMore() {
    if (!accountId) return;
    setLoadingMore(true);
    const { data, error: fetchError } = await createClient().from("meta_lead_submissions")
      .select("id,page_id,leadgen_id,form_name,form_id,ad_id,contact_id,field_data,submitted_at")
      .eq("account_id", accountId).order("submitted_at", { ascending: false })
      .range(submissions.length, submissions.length + 99);
    if (fetchError) setError(fetchError.message);
    else setSubmissions((previous) => [...previous, ...(data ?? []) as Submission[]]);
    setLoadingMore(false);
  }

  useEffect(() => { void load(); }, [load]);

  async function connectPage(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(null); setMessage(null);
    try {
      await api("/api/meta-leads/pages", { method: "POST", body: JSON.stringify({ pageId, pageToken }) });
      setPageId(""); setPageToken("");
      setMessage("Page connected and subscribed to new lead forms.");
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not connect Page."); }
    finally { setBusy(false); }
  }

  async function syncPage(page: Page) {
    setSyncing(page.page_id); setError(null); setMessage(null);
    try {
      const { forms } = await api<{ forms: { id: string; name: string }[] }>(`/api/meta-leads/forms?pageId=${page.page_id}`);
      let imported = 0;
      for (const form of forms) {
        let cursor: string | null = null;
        do {
          const result: { imported: number; nextCursor: string | null } = await api("/api/meta-leads/sync", {
            method: "POST", body: JSON.stringify({ pageId: page.page_id, formId: form.id, cursor }),
          });
          imported += result.imported;
          cursor = result.nextCursor;
          setMessage(`Importing ${form.name}… ${imported} new submissions saved.`);
        } while (cursor);
      }
      setMessage(`Sync complete: ${imported} new submissions saved from ${forms.length} forms.`);
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Sync failed."); }
    finally { setSyncing(null); }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="flex items-center gap-2 text-2xl font-semibold"><ClipboardList className="h-6 w-6 text-primary" />Lead forms</h1>
          <p className="mt-1 text-sm text-muted-foreground">Facebook and Instagram Instant Form answers, linked to your CRM contacts.</p></div>
        <Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}
      {message && <p role="status" className="rounded-lg border border-primary/30 bg-primary/10 p-3 text-sm">{message}</p>}

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">{canManage ? "Connect a Facebook Page" : "Connected Facebook Pages"}</h2>
        {canManage && <>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>In Meta for Developers, add the Page webhook and subscribe its <strong>leadgen</strong> field using the callback URL and verify token below.</li>
          <li>Grant the app <strong>leads_retrieval</strong> and Page permissions, and give it lead access for the Page in Meta Business Settings.</li>
          <li>Generate a Page access token for that Page. Enter the Page ID and token here; the CRM will subscribe the app to the Page.</li>
          <li>Use “Sync past leads” to import existing available submissions. New submissions arrive automatically.</li>
        </ol>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div><label className="mb-1 block text-xs text-muted-foreground">Page webhook callback URL</label><Input readOnly value={webhookUrl} onFocus={(event) => event.currentTarget.select()} /></div>
          <div><label className="mb-1 block text-xs text-muted-foreground">Page webhook verify token</label><Input readOnly value={verifyToken ?? "Configure META_APP_SECRET first"} onFocus={(event) => event.currentTarget.select()} /></div>
        </div>
        <form onSubmit={(event) => void connectPage(event)} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1"><label className="mb-1 block text-xs text-muted-foreground">Facebook Page ID</label><Input value={pageId} onChange={(event) => setPageId(event.target.value)} placeholder="Page ID" required /></div>
          <div className="min-w-64 flex-[2]"><label className="mb-1 block text-xs text-muted-foreground">Page access token</label><Input type="password" autoComplete="off" value={pageToken} onChange={(event) => setPageToken(event.target.value)} placeholder="Paste Page token here" required /></div>
          <Button type="submit" disabled={busy || !verifyToken}>{busy ? "Connecting…" : "Connect Page"}</Button>
        </form>
        </>}
        <div className="mt-4 space-y-2">{pages.map((page) => <div key={page.page_id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
          <span><strong>{page.page_name}</strong> <span className="text-muted-foreground">({page.page_id})</span></span>
          {canManage && <Button variant="outline" size="sm" disabled={!!syncing} onClick={() => void syncPage(page)}>{syncing === page.page_id ? "Syncing…" : "Sync past leads"}</Button>}
        </div>)}</div>
      </section>

      <section className="rounded-xl border border-border bg-card">
        <div className="border-b border-border p-5"><h2 className="text-lg font-semibold">Form submissions</h2><p className="text-xs text-muted-foreground">{total} saved submissions. Every answer is preserved below.</p></div>
        {submissions.length === 0 ? <p className="p-6 text-sm text-muted-foreground">No form submissions yet. Connect a Page, then sync past leads or submit a test lead.</p> :
          <div className="divide-y divide-border">{submissions.map((submission) => <article key={submission.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-medium">{answer(submission.field_data, "full_name") || answer(submission.field_data, "first_name") || answer(submission.field_data, "email") || `Lead ${submission.leadgen_id}`}</h3>
              <p className="text-xs text-muted-foreground">{submission.form_name || submission.form_id || "Unnamed form"} · {new Date(submission.submitted_at).toLocaleString()}</p></div>
              {submission.contact_id && <Link href={`/contacts?contact=${submission.contact_id}`} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">Open contact <ExternalLink className="h-3 w-3" /></Link>}</div>
            <dl className="mt-3 grid gap-2 sm:grid-cols-2">{submission.field_data.map((field, index) => <div key={`${field.name}-${index}`} className="rounded-md bg-muted/50 p-2 text-sm"><dt className="text-xs text-muted-foreground">{field.name.replaceAll("_", " ")}</dt><dd className="break-words">{field.values.join(", ") || "—"}</dd></div>)}</dl>
            {submission.ad_id && <p className="mt-2 text-xs text-muted-foreground">Ad ID: {submission.ad_id}</p>}
          </article>)}</div>}
        {submissions.length < total && <div className="border-t border-border p-4 text-center"><Button variant="outline" disabled={loadingMore} onClick={() => void loadMore()}>{loadingMore ? "Loading…" : "Load more submissions"}</Button></div>}
      </section>
    </div>
  );
}
