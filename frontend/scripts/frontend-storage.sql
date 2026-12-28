CREATE SCHEMA IF NOT EXISTS web_assets;
CREATE TABLE IF NOT EXISTS web_assets.cli (
  version text NOT NULL, name text NOT NULL, data bytea NOT NULL, PRIMARY KEY(version,name)
);
CREATE TABLE IF NOT EXISTS web_assets.checkpoint (id integer PRIMARY KEY CHECK(id=1), revision text NOT NULL);
CREATE TABLE IF NOT EXISTS web_assets.files (
  path text PRIMARY KEY, content text NOT NULL, sha256 text NOT NULL, review_hash text NOT NULL,
  revision text NOT NULL, deleted integer NOT NULL
);
CREATE TABLE IF NOT EXISTS web_assets.review_versions (
  review_hash text PRIMARY KEY, path text NOT NULL, sha256 text NOT NULL, revision text NOT NULL,
  deleted integer NOT NULL, content text NOT NULL
);
