const GRAPH_BASE = 'https://graph.facebook.com/v27.0';

export type MetaField = { name: string; values: string[] };
export type MetaLead = {
  id: string;
  created_time?: string;
  form_id?: string;
  ad_id?: string;
  adset_id?: string;
  campaign_id?: string;
  field_data?: MetaField[];
};

export class MetaGraphError extends Error {
  constructor(public status: number, public code?: number) {
    super(`Meta Graph API returned ${status}${code ? ` (code ${code})` : ''}`);
  }
}

export async function graphGet<T>(path: string, token: string, fields?: string): Promise<T> {
  const url = new URL(`${GRAPH_BASE}/${path}`);
  if (fields) url.searchParams.set('fields', fields);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json() as T & { error?: { code?: number } };
  if (!response.ok || body.error) throw new MetaGraphError(response.status, body.error?.code);
  return body;
}

export async function graphPost(path: string, token: string, params: Record<string, string>): Promise<void> {
  const response = await fetch(`${GRAPH_BASE}/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(params),
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: { code?: number } };
    throw new MetaGraphError(response.status, body.error?.code);
  }
}

export function metaLeadFields(lead: MetaLead): MetaField[] {
  if (!Array.isArray(lead.field_data)) return [];
  return lead.field_data.filter((f): f is MetaField =>
    !!f && typeof f.name === 'string' && Array.isArray(f.values)
  ).map((f) => ({ name: f.name, values: f.values.filter((v): v is string => typeof v === 'string') }));
}

export function firstAnswer(fields: MetaField[], ...names: string[]): string | null {
  for (const name of names) {
    const value = fields.find((f) => f.name.toLowerCase() === name)?.values[0]?.trim();
    if (value) return value;
  }
  return null;
}

export async function listPageForms(pageId: string, token: string): Promise<{ id: string; name: string }[]> {
  const forms: { id: string; name: string }[] = [];
  let after: string | undefined;
  for (let page = 0; page < 20; page++) {
    const path = `${pageId}/leadgen_forms?limit=100${after ? `&after=${encodeURIComponent(after)}` : ''}`;
    const result = await graphGet<{
      data: { id: string; name?: string }[];
      paging?: { cursors?: { after?: string }; next?: string };
    }>(path, token, 'id,name');
    forms.push(...result.data.filter((form) => /^\d+$/.test(form.id)).map((form) => ({ id: form.id, name: form.name || form.id })));
    if (!result.paging?.next || !result.paging.cursors?.after) break;
    after = result.paging.cursors.after;
  }
  return forms;
}
