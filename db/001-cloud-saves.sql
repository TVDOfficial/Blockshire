BEGIN;

CREATE SCHEMA IF NOT EXISTS blockshire_cloud;
REVOKE ALL ON SCHEMA blockshire_cloud FROM PUBLIC;

CREATE TABLE IF NOT EXISTS blockshire_cloud.world (
  owner text PRIMARY KEY CHECK (length(owner) BETWEEN 1 AND 255),
  revision integer NOT NULL CHECK (revision >= 1),
  saved_at timestamptz NOT NULL,
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object')
);

CREATE TABLE IF NOT EXISTS blockshire_cloud.presence (
  owner text PRIMARY KEY CHECK (length(owner) BETWEEN 1 AND 255),
  device uuid,
  generation integer NOT NULL CHECK (generation >= 1),
  expires_at timestamptz,
  last_takeover_at timestamptz NOT NULL,
  CHECK ((device IS NULL) = (expires_at IS NULL))
);

-- No raw table grants to the runtime connection. Only these vetted entry
-- points can read or change its account records. The API supplies the owner
-- from the verified Neon session, never from request data.
CREATE OR REPLACE FUNCTION blockshire_cloud.read(p_owner text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT jsonb_build_object('revision',w.revision,'updatedAt',w.saved_at,'save',w.snapshot)
    FROM blockshire_cloud.world w WHERE w.owner = p_owner
$$;

CREATE OR REPLACE FUNCTION blockshire_cloud.status(p_owner text,p_device uuid,p_generation integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT jsonb_build_object('revision',coalesce(w.revision,0),'updatedAt',w.saved_at) ||
    CASE WHEN p.device = p_device AND p.generation = p_generation AND p.expires_at > now()
      THEN jsonb_build_object('generation',p.generation,'expiresAt',p.expires_at)
      ELSE jsonb_build_object('error','lease_lost')
    END
  FROM (VALUES (p_owner)) account(owner)
  LEFT JOIN blockshire_cloud.presence p USING (owner)
  LEFT JOIN blockshire_cloud.world w USING (owner)
$$;

-- One account owns one save slot. Save/lease changes use the same per-owner
-- transaction lock; all nonmutating status checks are normal queries.
CREATE OR REPLACE FUNCTION blockshire_cloud.change(
  p_owner text, p_action text, p_device uuid, p_generation integer,
  p_base integer DEFAULT NULL, p_snapshot jsonb DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  ts timestamptz;
  v_lease blockshire_cloud.presence%ROWTYPE;
  v_world blockshire_cloud.world%ROWTYPE;
  meta jsonb;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('claim','switch','renew','release','save')
    OR p_owner IS NULL OR length(p_owner) NOT BETWEEN 1 AND 255 OR p_device IS NULL
    OR (p_action IN ('renew','release','save') AND (p_generation IS NULL OR p_generation < 1))
    OR (p_action = 'save' AND (p_base IS NULL OR p_base < 0 OR p_snapshot IS NULL OR jsonb_typeof(p_snapshot) <> 'object'))
  THEN
    RAISE EXCEPTION 'invalid world change';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('blockshire-cloud:' || p_owner,0));
  ts := clock_timestamp();
  SELECT * INTO v_lease FROM blockshire_cloud.presence WHERE owner = p_owner;
  -- Load only metadata for leases. Loading a full JSON snapshot would cause
  -- avoidable decompression and I/O on heartbeat and conflict paths.
  SELECT revision,saved_at INTO v_world.revision,v_world.saved_at
    FROM blockshire_cloud.world WHERE owner = p_owner;
  meta := jsonb_build_object('revision',coalesce(v_world.revision,0),'updatedAt',v_world.saved_at);

  IF p_action IN ('claim','switch') THEN
    IF v_lease.expires_at > ts AND v_lease.device IS DISTINCT FROM p_device AND p_action = 'claim' THEN
      RETURN meta || jsonb_build_object('error','already_playing');
    END IF;
    IF v_lease.expires_at > ts AND v_lease.device = p_device THEN
      RETURN meta || jsonb_build_object('generation',v_lease.generation,'expiresAt',v_lease.expires_at);
    END IF;
    -- Prevent hot takeover/release loops from generating unbounded writes even
    -- for a legitimate session. Ordinary polls never use this function.
    IF v_lease.last_takeover_at > ts - INTERVAL '5 seconds' THEN
      RETURN meta || jsonb_build_object('error','rate_limited','retryAfter',5);
    END IF;
    INSERT INTO blockshire_cloud.presence (owner,device,generation,expires_at,last_takeover_at)
    VALUES (p_owner,p_device,1,ts+INTERVAL '3 minutes',ts-INTERVAL '5 seconds')
    ON CONFLICT (owner) DO UPDATE SET
      device = EXCLUDED.device,
      generation = presence.generation+1,
      expires_at = EXCLUDED.expires_at,
      last_takeover_at = ts
    RETURNING * INTO v_lease;
    RETURN meta || jsonb_build_object('generation',v_lease.generation,'expiresAt',v_lease.expires_at);
  END IF;

  IF v_lease.expires_at IS NULL OR v_lease.expires_at <= ts OR
    v_lease.device IS DISTINCT FROM p_device OR v_lease.generation IS DISTINCT FROM p_generation
  THEN
    RETURN meta || jsonb_build_object('error','lease_lost');
  END IF;

  IF p_action = 'release' THEN
    UPDATE blockshire_cloud.presence SET device = NULL, expires_at = NULL WHERE owner = p_owner;
    RETURN jsonb_build_object('released',true);
  END IF;

  IF p_action = 'renew' THEN
    IF v_lease.expires_at <= ts + INTERVAL '60 seconds' THEN
      UPDATE blockshire_cloud.presence SET expires_at = ts+INTERVAL '3 minutes'
        WHERE owner = p_owner RETURNING * INTO v_lease;
    END IF;
    RETURN meta || jsonb_build_object('generation',v_lease.generation,'expiresAt',v_lease.expires_at);
  END IF;

  SELECT snapshot INTO v_world.snapshot FROM blockshire_cloud.world WHERE owner = p_owner;
  IF v_world.snapshot = p_snapshot THEN
    -- Idempotent repeats (including response loss) avoid all DB writes.
    RETURN meta || jsonb_build_object('unchanged',true,'expiresAt',v_lease.expires_at);
  END IF;
  IF p_base <> coalesce(v_world.revision,0) THEN
    RETURN meta || jsonb_build_object('error','revision_conflict');
  END IF;
  IF v_world.saved_at > ts - INTERVAL '45 seconds' THEN
    RETURN meta || jsonb_build_object(
      'error','rate_limited','retryAfter',
      GREATEST(1,ceil(EXTRACT(epoch FROM (v_world.saved_at + INTERVAL '45 seconds' - ts)))::integer)
    );
  END IF;
  INSERT INTO blockshire_cloud.world (owner,revision,saved_at,snapshot)
  VALUES (p_owner,1,ts,p_snapshot)
  ON CONFLICT (owner) DO UPDATE SET
    revision = world.revision+1,
    saved_at = EXCLUDED.saved_at,
    snapshot = EXCLUDED.snapshot
  RETURNING world.revision,world.saved_at INTO v_world.revision,v_world.saved_at;
  IF v_lease.expires_at <= ts + INTERVAL '60 seconds' THEN
    UPDATE blockshire_cloud.presence SET expires_at = ts+INTERVAL '3 minutes'
      WHERE owner = p_owner RETURNING * INTO v_lease;
  END IF;
  RETURN jsonb_build_object('revision',v_world.revision,'updatedAt',v_world.saved_at,
    'unchanged',false,'expiresAt',v_lease.expires_at);
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA blockshire_cloud FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION blockshire_cloud.read(text), blockshire_cloud.status(text,uuid,integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION blockshire_cloud.change(text,text,uuid,integer,integer,jsonb) FROM PUBLIC;
COMMIT;
