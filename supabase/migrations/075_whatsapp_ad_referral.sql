-- Meta attaches Click to WhatsApp ad details to the inbound message that
-- started the visit. Keep them on that message so later visits retain their
-- own source and the inbox can display the most recent referral.
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS ad_referral JSONB;

COMMENT ON COLUMN public.messages.ad_referral IS
  'Ad or post referral supplied by Meta on an inbound WhatsApp message.';
