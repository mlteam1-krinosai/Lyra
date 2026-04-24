-- Data fix (one-off): assign existing clinic to specific user with no clinic_id.
-- Assign existing clinic to the user who has no clinic_id
UPDATE public.profiles 
SET clinic_id = '660cfc91-993d-497a-bff2-85292d05b6fa' 
WHERE user_id = '3fc7e64e-f7e1-4173-a0ad-c7ce7873b5c7' 
  AND clinic_id IS NULL;
