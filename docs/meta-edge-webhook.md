# Meta webhook through a Supabase Edge Function

`meta-whatsapp-webhook` is the public Meta callback. It verifies GET requests
with `META_WEBHOOK_VERIFY_TOKEN`, validates the POST signature over the raw
body with `META_APP_SECRET`, then forwards the signed bytes to the existing
Next.js `/api/whatsapp/webhook` route. That route remains the sole event
processor: it resolves the tenant from `whatsapp_config.phone_number_id` and
uses its existing idempotent database writes. Do not configure Meta to send to
both URLs. There is no new database migration for this function.

## Deploy

1. Deploy the Next.js CRM at a public HTTPS URL. Its
   `/api/whatsapp/webhook` route must be reachable and have the same
   `META_APP_SECRET` configured. Apply the CRM's existing database migrations
   separately before expecting event persistence.
2. Link this repository to your Supabase project with `supabase login` and
   `supabase link --project-ref YOUR_PROJECT_REF`.
3. Set Edge Function secrets without putting values on the command line or in
   source control. For example, create a local ignored secrets file from
   `supabase/functions/.env.example`, populate it, then run
   `supabase secrets set --env-file supabase/functions/.env.local`.
   Use the **same** Meta App Secret in Next.js and the Edge Function.
   `META_WEBHOOK_PROCESSOR_URL` must be the full public HTTPS URL ending in
   `/api/whatsapp/webhook`. Keep the secrets file out of Git.
4. Run `supabase functions deploy meta-whatsapp-webhook --no-verify-jwt`.
   The per-function `verify_jwt = false` setting in `supabase/config.toml`
   also allows Meta's unauthenticated requests; this does not change other
   functions. GET verification and POST HMAC are the authentication checks.
5. In Meta's WhatsApp webhook settings, use
   `https://YOUR_PROJECT_REF.supabase.co/functions/v1/meta-whatsapp-webhook`
   as Callback URL and enter the exact `META_WEBHOOK_VERIFY_TOKEN` value as
   Verify token. Subscribe the relevant WhatsApp Business Account to the
   `messages` field. Meta must target this URL only.

The Edge Function returns 502 when the Next.js processor rejects a signed
event, so Meta can retry. The existing processor acknowledges before its
background work completes; its database idempotency handles redelivery.
