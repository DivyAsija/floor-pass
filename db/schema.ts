// Idempotent initial schema for an empty Postgres database.
// The advisory lock in db/index.ts serializes simultaneous serverless cold starts.
export const schema = `
 CREATE TABLE IF NOT EXISTS fp_parties (
   id text PRIMARY KEY,
   details jsonb NOT NULL,
   updated_at timestamptz NOT NULL DEFAULT now()
 );
 CREATE TABLE IF NOT EXISTS fp_bookings (
   id uuid PRIMARY KEY,
   pass text UNIQUE NOT NULL,
   visitor text NOT NULL,
   party_id text NOT NULL,
   party_snapshot jsonb NOT NULL,
   created_at timestamptz NOT NULL DEFAULT now(),
   promo_opt_in_at timestamptz,
   promo_opt_out_at timestamptz,
   cancelled_at timestamptz
 );
 CREATE INDEX IF NOT EXISTS fp_visitor ON fp_bookings(visitor, created_at DESC);
 CREATE INDEX IF NOT EXISTS fp_event ON fp_bookings(party_id);
 CREATE TABLE IF NOT EXISTS fp_guests (
   booking_id uuid NOT NULL REFERENCES fp_bookings(id) ON DELETE CASCADE,
   position integer NOT NULL CHECK(position>=0),
   full_name text NOT NULL,
   mobile text NOT NULL,
   age integer NOT NULL CHECK(age BETWEEN 1 AND 120),
   gender text NOT NULL CHECK(gender IN ('Female', 'Male', 'Other')),
   active_party_id text,
   PRIMARY KEY (booking_id,position),
   UNIQUE (active_party_id,mobile)
 );
 CREATE TABLE IF NOT EXISTS fp_images (
   id uuid PRIMARY KEY,
   mime text NOT NULL,
   image bytea NOT NULL,
   created_at timestamptz NOT NULL DEFAULT now()
 );
`;
