
-- Add RLS policies to global_knowledge and clinic_knowledge tables
-- RLS is already enabled (auto-enabled by rls_auto_enable trigger), but no policies exist

-- ============ global_knowledge ============
-- Authenticated users can read global knowledge
CREATE POLICY "Authenticated users can read global knowledge"
ON public.global_knowledge FOR SELECT
TO authenticated
USING (true);

-- Admins can manage (insert/update/delete) global knowledge
CREATE POLICY "Admins can manage global knowledge"
ON public.global_knowledge FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update global knowledge"
ON public.global_knowledge FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete global knowledge"
ON public.global_knowledge FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));

-- ============ clinic_knowledge ============
-- Clinic users can read their own clinic's knowledge
CREATE POLICY "Clinic users can read own knowledge"
ON public.clinic_knowledge FOR SELECT
TO authenticated
USING (
  (metadata->>'clinic_id')::uuid = public.get_user_clinic_id(auth.uid())
);

-- Admins can read all clinic knowledge (but per memory: admins should NOT access clinic-specific docs)
-- So we do NOT add admin SELECT policy for clinic_knowledge

-- Clinic users can insert their own knowledge
CREATE POLICY "Clinic users can insert own knowledge"
ON public.clinic_knowledge FOR INSERT
TO authenticated
WITH CHECK (
  (metadata->>'clinic_id')::uuid = public.get_user_clinic_id(auth.uid())
);

-- Clinic users can delete their own knowledge
CREATE POLICY "Clinic users can delete own knowledge"
ON public.clinic_knowledge FOR DELETE
TO authenticated
USING (
  (metadata->>'clinic_id')::uuid = public.get_user_clinic_id(auth.uid())
);
