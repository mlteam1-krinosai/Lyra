-- Insurance plans table + RLS + plan-documents storage bucket policies.

-- Create insurance_plans table
CREATE TABLE public.insurance_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL,
  payer_name TEXT NOT NULL,
  plan_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT,
  file_size INTEGER,
  uploaded_by UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.insurance_plans ENABLE ROW LEVEL SECURITY;

-- Clinic-only policies (no admin access)
CREATE POLICY "Clinic users can view own plans"
ON public.insurance_plans FOR SELECT
USING (clinic_id = get_user_clinic_id(auth.uid()));

CREATE POLICY "Clinic users can insert plans"
ON public.insurance_plans FOR INSERT
WITH CHECK (clinic_id = get_user_clinic_id(auth.uid()));

CREATE POLICY "Clinic users can update own plans"
ON public.insurance_plans FOR UPDATE
USING (clinic_id = get_user_clinic_id(auth.uid()))
WITH CHECK (clinic_id = get_user_clinic_id(auth.uid()));

CREATE POLICY "Clinic users can delete own plans"
ON public.insurance_plans FOR DELETE
USING (clinic_id = get_user_clinic_id(auth.uid()));

-- Updated_at trigger
CREATE TRIGGER update_insurance_plans_updated_at
BEFORE UPDATE ON public.insurance_plans
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Storage bucket for plan documents
INSERT INTO storage.buckets (id, name, public) VALUES ('plan-documents', 'plan-documents', false);

-- Storage policies: clinic users only
CREATE POLICY "Clinic users can upload plan files"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'plan-documents' AND auth.uid() IS NOT NULL);

CREATE POLICY "Clinic users can view own plan files"
ON storage.objects FOR SELECT
USING (bucket_id = 'plan-documents' AND auth.uid() IS NOT NULL);

CREATE POLICY "Clinic users can delete own plan files"
ON storage.objects FOR DELETE
USING (bucket_id = 'plan-documents' AND auth.uid() IS NOT NULL);
