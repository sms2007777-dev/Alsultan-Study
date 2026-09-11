UPDATE public.profiles
SET must_change_password = false,
    updated_at = now()
WHERE must_change_password = true;