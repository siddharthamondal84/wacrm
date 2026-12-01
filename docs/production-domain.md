# CRM production domain

The CRM is served at `https://wacrm.conversaflow.app`. The root domain
`conversaflow.app` and `www` are reserved for the separate marketing site.

## Vercel

In the `wacrm` project, set the **Production** environment variable
`NEXT_PUBLIC_SITE_URL` to `https://wacrm.conversaflow.app` and redeploy.
This value is used when generating invitation links. Keep server-only keys
such as `SUPABASE_SERVICE_ROLE_KEY` out of `NEXT_PUBLIC_` variables.

The Git-connected project deploys commits pushed to `main` automatically.
Changing a Vercel environment variable requires a new deployment before
it takes effect.

## Supabase Auth

The hosted project's Site URL is `https://wacrm.conversaflow.app`.
Allowed redirects include `https://wacrm.conversaflow.app/**` and the
previous `https://wacrm-indol.vercel.app/**` during the transition.
Sign-up generates a callback URL from the browser's current origin.
Password-reset emails use the recovery template in `supabase/config.toml`
and open `/confirm-recovery` before verifying the token. Request a new
email when testing a changed template; previously sent links keep their
original URL.

## Meta WhatsApp webhook

In the Meta App Dashboard, set the WhatsApp webhook callback URL to
`https://wacrm.conversaflow.app/api/whatsapp/webhook`. Keep the existing
verify token and subscribed `messages` field. The route checks GET
verification and verifies signatures on POST; do not disable either.
Use a real inbound message to confirm delivery in Inbox after changing
the callback. The separate Supabase Edge forwarder is not deployed on
this project, so its example processor URL is not an active setting.
