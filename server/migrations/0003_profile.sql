-- The Profile: what Garmr does not supply. NULL until the User fills the form after first sign-in.
ALTER TABLE users ADD COLUMN gender TEXT CHECK (gender IN ('male', 'female'));
ALTER TABLE users ADD COLUMN birthdate TEXT; -- YYYY-MM-DD, checked by the API
