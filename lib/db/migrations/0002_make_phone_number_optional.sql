-- Allow verified email-only accounts; preserve existing phone numbers.
ALTER TABLE users ALTER COLUMN phone_number DROP NOT NULL;
