-- Accounts, practice, scores and friends groups. Every table is reached only through netlify/functions/app.mjs.
CREATE TABLE users (
  id uuid PRIMARY KEY,                       -- the Netlify Identity user id
  email text NOT NULL,
  name text,                                 -- shown on leaderboards; null until the person chooses one
  country char(2),
  public boolean NOT NULL DEFAULT false,     -- may appear on the global, country and streak boards
  hidden boolean NOT NULL DEFAULT false,     -- taken off those boards by an admin
  mail_ok boolean NOT NULL DEFAULT false,    -- agreed to receive email from the app
  mail_ok_at timestamptz,
  goal smallint NOT NULL DEFAULT 20,         -- minutes a day
  goal_at bigint NOT NULL DEFAULT 0,         -- when the goal was last changed, ms
  streak integer NOT NULL DEFAULT 0,
  best integer NOT NULL DEFAULT 0,
  streak_until date,                         -- the streak is alive up to and including this day
  created_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX users_streak ON users (streak DESC) WHERE public AND NOT hidden;

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user ON sessions (user_id);

-- A phone app waiting for its owner to sign in through the browser.
CREATE TABLE links (
  id text PRIMARY KEY,
  secret_hash text NOT NULL,
  user_id uuid REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- What each device counted, then the day's total in "days".
CREATE TABLE practice (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  day date NOT NULL,
  device text NOT NULL,
  seconds integer NOT NULL,
  cards integer NOT NULL,
  correct integer NOT NULL,
  PRIMARY KEY (user_id, day, device)
);
CREATE TABLE days (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  day date NOT NULL,
  seconds integer NOT NULL,
  points integer NOT NULL,
  met boolean NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE INDEX days_day ON days (day) INCLUDE (user_id, points);

CREATE TABLE groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  owner uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE members (
  group_id uuid NOT NULL REFERENCES groups ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX members_user ON members (user_id);

-- Flashcard progress, one row per two-page batch.
CREATE SEQUENCE progress_rev;
CREATE TABLE progress (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  batch smallint NOT NULL,
  cards jsonb NOT NULL,
  rev bigint NOT NULL,
  PRIMARY KEY (user_id, batch)
);
CREATE INDEX progress_rev_idx ON progress (user_id, rev);
