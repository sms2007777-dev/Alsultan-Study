ALTER TYPE public.case_status ADD VALUE IF NOT EXISTS 'with_vice_principal';
ALTER TYPE public.case_status ADD VALUE IF NOT EXISTS 'returned_for_completion';
ALTER TYPE public.case_status ADD VALUE IF NOT EXISTS 'with_counselor';
ALTER TYPE public.case_status ADD VALUE IF NOT EXISTS 'follow_up';