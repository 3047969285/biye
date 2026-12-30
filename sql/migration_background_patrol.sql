-- MySQL 8.0.14+，时间随业务库（中国标准时间）。重跑不重置工作人员反馈和巡检进度。
CREATE TABLE IF NOT EXISTS atlas_patrol_clock (
  id TINYINT PRIMARY KEY, due DATETIME NOT NULL, owner_id VARCHAR(36),
  checked_at DATETIME, scans BIGINT NOT NULL DEFAULT 0, devices INT DEFAULT 0,
  estimated INT DEFAULT 0, elapsed_ms BIGINT DEFAULT 0
) ENGINE=InnoDB;
INSERT IGNORE INTO atlas_patrol_clock(id,due) VALUES(1,NOW());

CREATE TABLE IF NOT EXISTS atlas_patrol_line (
  upstream VARCHAR(36) NOT NULL, downstream VARCHAR(36) NOT NULL, line_name VARCHAR(80) NOT NULL,
  PRIMARY KEY(upstream,downstream,line_name), KEY by_end(downstream), CHECK(upstream<>downstream)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS atlas_patrol_event (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, live_key VARCHAR(100) NULL, device_id VARCHAR(36) NOT NULL,
  alert_id BIGINT NULL, severity TINYINT NOT NULL, title VARCHAR(120) NOT NULL, evidence TEXT NOT NULL,
  peers TEXT NOT NULL, peer_id BIGINT, signature VARCHAR(64) NOT NULL, sampled_at BIGINT NULL,
  opened_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at DATETIME NULL, next_try DATETIME NULL DEFAULT CURRENT_TIMESTAMP, attempts INT NOT NULL DEFAULT 0,
  cause VARCHAR(255), plan VARCHAR(512), reasoning VARCHAR(512), review_token VARCHAR(36),
  UNIQUE KEY current_event(live_key), KEY queue(closed_at,next_try), KEY history(device_id,opened_at),
  KEY by_day(opened_at), KEY priority(closed_at,severity,changed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS atlas_patrol_feedback (
  event_id BIGINT NOT NULL, signature VARCHAR(64) NOT NULL, user_id BIGINT NOT NULL, verdict VARCHAR(16) NOT NULL,
  reviewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(event_id,signature,user_id),
  CONSTRAINT patrol_event_ref FOREIGN KEY(event_id) REFERENCES atlas_patrol_event(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS atlas_patrol_report (
  report_day DATE PRIMARY KEY, generated_at DATETIME NOT NULL, scans INT NOT NULL,
  devices INT NOT NULL, estimated INT NOT NULL, alerts INT NOT NULL, forecasts INT NOT NULL,
  urgent INT NOT NULL, repairs INT NOT NULL, finished INT NOT NULL, opened INT NOT NULL, highlights TEXT NOT NULL
) ENGINE=InnoDB;
