-- Remove broad staff access to complete profile rows.
-- Supervisors work from ticket IDs and ticket content; they do not need customer email addresses.
drop policy if exists profiles_read_staff on public.profiles;
