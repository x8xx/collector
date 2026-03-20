CREATE TYPE format_type AS ENUM ('raw', 'url', 'file');

CREATE TABLE collected_items (
    id SERIAL PRIMARY KEY,
    identifier VARCHAR(255) NOT NULL,
    data TEXT NOT NULL,
    format format_type NOT NULL DEFAULT 'raw',
    profile VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_collected_items_profile ON collected_items(profile);
CREATE INDEX idx_collected_items_created_at ON collected_items(created_at);
