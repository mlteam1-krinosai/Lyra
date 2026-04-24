-- Plan-documents storage: enforce clinic-scoped folder isolation (replace overly permissive policies).

-- Fix plan-documents storage bucket: enforce clinic-scoped folder isolation
-- Drop existing overly permissive policies
DROP POLICY IF EXISTS "Clinic users can upload plan files" ON storage.objects;
DROP POLICY IF EXISTS "Clinic users can view own plan files" ON storage.objects;
DROP POLICY IF EXISTS "Clinic users can delete own plan files" ON storage.objects;

-- Create clinic-scoped upload policy (folder must match user's clinic_id)
CREATE POLICY "Clinic users can upload to own folder"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'plan-documents'
  AND (storage.foldername(name))[1] = get_user_clinic_id(auth.uid())::text
);

-- Create clinic-scoped read policy
CREATE POLICY "Clinic users can read own folder"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'plan-documents'
  AND (storage.foldername(name))[1] = get_user_clinic_id(auth.uid())::text
);

-- Create clinic-scoped delete policy
CREATE POLICY "Clinic users can delete own files"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'plan-documents'
  AND (storage.foldername(name))[1] = get_user_clinic_id(auth.uid())::text
);

-- Admins get full access to plan-documents
CREATE POLICY "Admins full access to plan docs"
ON storage.objects FOR ALL
USING (
  bucket_id = 'plan-documents'
  AND has_role(auth.uid(), 'admin'::app_role)
);
