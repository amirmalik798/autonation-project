ALTER TABLE inquiries
  ADD COLUMN IF NOT EXISTS priority VARCHAR(12) NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS assigned_to VARCHAR(160),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS last_contacted_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ck_inquiries_priority'
      AND conrelid = 'inquiries'::regclass
  ) THEN
    ALTER TABLE inquiries
      ADD CONSTRAINT ck_inquiries_priority
      CHECK (priority IN ('low', 'normal', 'high', 'urgent'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_inquiries_status_created
  ON inquiries (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inquiries_priority_created
  ON inquiries (priority, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inquiries_assigned_to
  ON inquiries (assigned_to) WHERE assigned_to IS NOT NULL;

CREATE TABLE IF NOT EXISTS inquiry_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_id UUID NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
  event_type VARCHAR(24) NOT NULL
    CHECK (event_type IN ('created', 'note', 'status', 'priority', 'assignment')),
  body TEXT NOT NULL,
  actor_email VARCHAR(254),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inquiry_activities_timeline
  ON inquiry_activities (inquiry_id, created_at DESC);

-- Backfill a useful creation event for enquiries submitted before this CRM migration.
INSERT INTO inquiry_activities (inquiry_id, event_type, body, created_at)
SELECT i.id, 'created', 'Enquiry received via ' || COALESCE(NULLIF(i.source, ''), 'website'), i.created_at
FROM inquiries i
WHERE NOT EXISTS (
  SELECT 1 FROM inquiry_activities a
  WHERE a.inquiry_id = i.id AND a.event_type = 'created'
);
