-- Add last_seen field to users table
ALTER TABLE users
ADD COLUMN last_seen TIMESTAMP NULL DEFAULT NULL AFTER profile_image;
