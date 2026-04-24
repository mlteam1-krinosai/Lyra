-- Initial schema: app_role, clinics, profiles, user_roles, chats, chat_messages, chat_attachments, RLS, triggers.

-- 1. Enum
CREATE TYPE public.app_role AS ENUM ('admin', 'clinic');

-- 2. Tables
CREATE TABLE public.clinics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  clinic_id uuid REFERENCES public.clinics(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);

CREATE TABLE public.chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id),
  title text DEFAULT 'New chat',
  workflow text DEFAULT 'verification',
  pinned boolean DEFAULT false,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  role text NOT NULL,
  content text NOT NULL,
  structured jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.chat_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  file_path text NOT NULL,
  file_name text NOT NULL,
  file_type text,
  file_size integer,
  uploaded_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Enable RLS on all tables
ALTER TABLE public.clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_attachments ENABLE ROW LEVEL SECURITY;

-- 4. Security definer functions
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE OR REPLACE FUNCTION public.get_user_clinic_id(_user_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT clinic_id FROM public.profiles
  WHERE user_id = _user_id
  LIMIT 1
$$;

-- 5. Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, full_name)
  VALUES (NEW.id, NEW.raw_user_meta_data ->> 'full_name');
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 6. Updated_at trigger
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_clinics_updated_at BEFORE UPDATE ON public.clinics FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_chats_updated_at BEFORE UPDATE ON public.chats FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 7. RLS Policies

-- profiles
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Allow trigger insert" ON public.profiles FOR INSERT WITH CHECK (true);

-- user_roles
CREATE POLICY "Users can view own roles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all roles" ON public.user_roles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can insert roles" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update roles" ON public.user_roles FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete roles" ON public.user_roles FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- clinics
CREATE POLICY "Clinic users can view own clinic" ON public.clinics FOR SELECT TO authenticated USING (id = public.get_user_clinic_id(auth.uid()));
CREATE POLICY "Admins can view all clinics" ON public.clinics FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can insert clinics" ON public.clinics FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update clinics" ON public.clinics FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete clinics" ON public.clinics FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- chats
CREATE POLICY "Clinic users can view own chats" ON public.chats FOR SELECT TO authenticated USING (clinic_id = public.get_user_clinic_id(auth.uid()));
CREATE POLICY "Admins can view all chats" ON public.chats FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Clinic users can create chats" ON public.chats FOR INSERT TO authenticated WITH CHECK (clinic_id = public.get_user_clinic_id(auth.uid()));
CREATE POLICY "Admins can create chats" ON public.chats FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Clinic users can update own chats" ON public.chats FOR UPDATE TO authenticated USING (clinic_id = public.get_user_clinic_id(auth.uid()));
CREATE POLICY "Admins can update all chats" ON public.chats FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Clinic users can delete own chats" ON public.chats FOR DELETE TO authenticated USING (clinic_id = public.get_user_clinic_id(auth.uid()));
CREATE POLICY "Admins can delete all chats" ON public.chats FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- chat_messages
CREATE POLICY "Clinic users can view own messages" ON public.chat_messages FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.chats WHERE chats.id = chat_id AND chats.clinic_id = public.get_user_clinic_id(auth.uid()))
);
CREATE POLICY "Admins can view all messages" ON public.chat_messages FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Clinic users can insert messages" ON public.chat_messages FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.chats WHERE chats.id = chat_id AND chats.clinic_id = public.get_user_clinic_id(auth.uid()))
);
CREATE POLICY "Admins can insert messages" ON public.chat_messages FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Clinic users can delete own messages" ON public.chat_messages FOR DELETE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.chats WHERE chats.id = chat_id AND chats.clinic_id = public.get_user_clinic_id(auth.uid()))
);
CREATE POLICY "Admins can delete messages" ON public.chat_messages FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- chat_attachments
CREATE POLICY "Clinic users can view own attachments" ON public.chat_attachments FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.chats WHERE chats.id = chat_id AND chats.clinic_id = public.get_user_clinic_id(auth.uid()))
);
CREATE POLICY "Admins can view all attachments" ON public.chat_attachments FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Clinic users can insert attachments" ON public.chat_attachments FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.chats WHERE chats.id = chat_id AND chats.clinic_id = public.get_user_clinic_id(auth.uid()))
);
CREATE POLICY "Admins can insert attachments" ON public.chat_attachments FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Clinic users can delete own attachments" ON public.chat_attachments FOR DELETE TO authenticated USING (uploaded_by = auth.uid());
CREATE POLICY "Admins can delete attachments" ON public.chat_attachments FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- 8. Storage bucket (private)
INSERT INTO storage.buckets (id, name, public) VALUES ('chat-attachments', 'chat-attachments', false);

-- Storage RLS policies
CREATE POLICY "Clinic users can read own files" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'chat-attachments' AND (
    public.has_role(auth.uid(), 'admin')
    OR (storage.foldername(name))[1] = public.get_user_clinic_id(auth.uid())::text
  )
);

CREATE POLICY "Clinic users can upload own files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'chat-attachments' AND (
    public.has_role(auth.uid(), 'admin')
    OR (storage.foldername(name))[1] = public.get_user_clinic_id(auth.uid())::text
  )
);

CREATE POLICY "Users can update own uploads" ON storage.objects FOR UPDATE TO authenticated USING (
  bucket_id = 'chat-attachments' AND (
    public.has_role(auth.uid(), 'admin')
    OR owner = auth.uid()
  )
);

CREATE POLICY "Users can delete own uploads" ON storage.objects FOR DELETE TO authenticated USING (
  bucket_id = 'chat-attachments' AND (
    public.has_role(auth.uid(), 'admin')
    OR owner = auth.uid()
  )
);

-- 9. Indexes for performance
CREATE INDEX idx_profiles_user_id ON public.profiles(user_id);
CREATE INDEX idx_profiles_clinic_id ON public.profiles(clinic_id);
CREATE INDEX idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX idx_chats_clinic_id ON public.chats(clinic_id);
CREATE INDEX idx_chats_created_by ON public.chats(created_by);
CREATE INDEX idx_chat_messages_chat_id ON public.chat_messages(chat_id);
CREATE INDEX idx_chat_attachments_chat_id ON public.chat_attachments(chat_id);
CREATE INDEX idx_chat_attachments_message_id ON public.chat_attachments(message_id);
