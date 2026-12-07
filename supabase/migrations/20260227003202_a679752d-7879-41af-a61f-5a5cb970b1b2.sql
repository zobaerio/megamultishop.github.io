
-- Update admin user password using auth.users (admin operation)
-- This uses the crypt function from pgcrypto
UPDATE auth.users 
SET encrypted_password = crypt('1q2w3e4r5t', gen_salt('bf'))
WHERE email = 'zobaerhasan431@gmail.com';
