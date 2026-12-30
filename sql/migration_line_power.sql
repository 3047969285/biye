-- 在 migration_background_patrol.sql 后执行。每条已登记线路仅保留最新有效的采集快照。
CREATE TABLE IF NOT EXISTS atlas_line_power (
  upstream VARCHAR(36) NOT NULL, downstream VARCHAR(36) NOT NULL, line_name VARCHAR(80) NOT NULL,
  active_mw DECIMAL(14,5) NOT NULL, rated_mw DECIMAL(14,5) NOT NULL,
  alarm BOOLEAN NOT NULL, sampled_at DATETIME(3) NOT NULL,
  PRIMARY KEY (upstream,downstream,line_name),
  FOREIGN KEY (upstream,downstream,line_name) REFERENCES atlas_patrol_line(upstream,downstream,line_name) ON DELETE CASCADE,
  CHECK (rated_mw>0), CHECK (alarm IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
