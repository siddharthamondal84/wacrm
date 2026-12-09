# Meta Instant Forms in the CRM

This integration is for Facebook and Instagram **Instant Forms** (Lead Ads).
WhatsApp Click to Chat ad referrals use the separate WhatsApp webhook and do
not contain Instant Form answers.

## Connect a Page

1. Open **Lead forms** in the CRM. Copy its Page webhook callback URL and
   verify token. The token is derived from the configured `META_APP_SECRET`;
   it is shown only to signed-in CRM members.
2. In Meta for Developers, open the same Meta app that owns the Page access
   token. Under **Webhooks**, configure the **Page** object with that URL and
   token, then subscribe to the `leadgen` field. This is separate from the
   WhatsApp Business Account `messages` subscription.
3. Give the app `leads_retrieval` and the Page permissions needed to list
   forms and subscribe the app (`pages_show_list`, `pages_read_engagement`,
   `pages_manage_metadata`; Meta may also require `pages_manage_ads` and
   `ads_management` for ad-level data). Grant the app lead access to the
   Page in Meta Business Settings. Production leads from people outside the
   app's roles may require Advanced Access and app review.
4. Generate a **Page access token** for that Page. Enter its Page ID and token
   in the CRM's Lead forms setup. The token is encrypted before storage and
   never sent back to the browser. Connecting calls Meta's
   `/{page-id}/subscribed_apps` endpoint with `leadgen`.
5. Submit a test lead through Meta's Lead Ads Testing Tool. Refresh Lead forms
   and verify the answers and linked CRM contact. Use **Sync past leads** to
   import submissions that Meta still makes available through its API.

Meta's `leadgen` webhook carries only IDs. The CRM retrieves the full
`field_data` from Graph API with the saved Page token, preserves every answer
and multi-select value, and ignores duplicate lead IDs. If Meta denies the
token or the Page subscription, the setup screen reports the Graph status and
code. The webhook returns a retryable error for temporary retrieval failures.

Do not paste the Page token into a support chat or a public document. Rotating
the token is done by connecting the same Page again with the replacement.
