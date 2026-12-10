-- Creates one invite code and its audit log entry, for `arena invite`.
-- psql variables: max_uses (1 to 1000) and note (empty for none).
-- Same code format as the admin endpoint (XXXX-XXXX from an alphabet without
-- 0/O and 1/I) and a UUIDv7 id; the audit entry has no actor and says "via cli".
WITH random AS (
  SELECT uuid_send(gen_random_uuid()) AS b
), letters AS (
  -- Fully random bytes of a v4 UUID; 32 divides 256, so every letter is as likely.
  SELECT string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + get_byte(b, i) % 32, 1), '' ORDER BY i) AS s
  FROM random, unnest(ARRAY[0, 1, 2, 3, 10, 11, 12, 13]) AS i
), invite AS (
  INSERT INTO invites (id, code, note, max_uses)
  SELECT
    encode(set_bit(set_bit(overlay(uuid_send(gen_random_uuid()) placing substring(int8send(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3) FROM 1 FOR 6), 52, 1), 53, 1), 'hex')::uuid,
    substr(s, 1, 4) || '-' || substr(s, 5, 4),
    left(NULLIF(:'note', ''), 200),
    :'max_uses'::int
  FROM letters
  RETURNING id, code, note, max_uses
)
INSERT INTO audit_log_entries (id, action, data)
SELECT
  encode(set_bit(set_bit(overlay(uuid_send(gen_random_uuid()) placing substring(int8send(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3) FROM 1 FOR 6), 52, 1), 53, 1), 'hex')::uuid,
  'invite.create',
  jsonb_build_object('inviteId', id, 'code', code, 'maxUses', max_uses, 'note', note, 'via', 'cli')
FROM invite
RETURNING data ->> 'code' AS code;
