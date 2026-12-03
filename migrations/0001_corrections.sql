CREATE TABLE IF NOT EXISTS corrections (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 kind TEXT NOT NULL,
 target TEXT NOT NULL,
 previous_value TEXT NOT NULL,
 value TEXT NOT NULL,
 original_value TEXT NOT NULL,
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS corrections_by_target ON corrections(kind, target, id);
