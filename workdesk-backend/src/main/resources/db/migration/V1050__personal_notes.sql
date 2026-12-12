-- Personal notes: each person's own notepad (links, details, anything). Only the owner can see or change them;
-- there is no admin view. A note can be sent as a copy to other Work Desk people (note_share): the receiver sees the
-- copy under Notes -> Received and can save it to their own notes.
create table note (
  id          bigint generated always as identity primary key,
  owner_id    bigint not null references employee(id) on delete cascade,
  title       varchar(200) not null default '',
  body        text not null default '',
  pinned      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index note_owner on note (owner_id, updated_at desc);

create table note_share (
  id          bigint generated always as identity primary key,
  from_id     bigint references employee(id) on delete set null,
  to_id       bigint not null references employee(id) on delete cascade,
  title       varchar(200) not null default '',
  body        text not null default '',
  message     varchar(1000) not null default '',
  sent_at     timestamptz not null default now(),
  read_at     timestamptz
);
create index note_share_to on note_share (to_id, sent_at desc);
