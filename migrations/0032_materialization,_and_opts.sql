-- Migration number: 0032 	 2026-12-20T18:25:24.100Z
CREATE INDEX idx_logs_timestamp_id ON logs(timestamp DESC, id DESC)
