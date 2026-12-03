-- Canonical pair uniqueness for contacts (A-B and B-A are the same relationship).
-- CHECK constraints are not used: MySQL rejects CHECK on columns that also have
-- foreign keys with ON DELETE CASCADE.
ALTER TABLE contacts
  ADD UNIQUE KEY uk_contacts_canonical ((LEAST(user_id, contact_user_id)), (GREATEST(user_id, contact_user_id)));
