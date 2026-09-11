UPDATE public.communication_settings
SET sms_provider = 'taqnyat', sms_enabled = true, sender_name = 'Sultan', updated_at = now()
WHERE sms_provider = 'taqnyat';