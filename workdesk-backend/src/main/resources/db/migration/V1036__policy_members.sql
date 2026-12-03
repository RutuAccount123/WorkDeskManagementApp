-- Policy members: each policy has an eligibility checklist ("criteria"). An admin shares the policy's link
-- (WhatsApp or anywhere); the person opens it without signing in, confirms each point and uploads the PDF
-- documents asked for. Their request waits for an admin, who adds them as a member of the policy or rejects it.

-- [{"text": "Age between 18 and 60", "needsDocument": true}, ...]
alter table policy add column criteria jsonb not null default '[]';
-- secret part of the share link (/p/{token}); null = sharing is off
alter table policy add column join_token varchar(64) unique;

create table policy_join_request (
  id             bigint generated always as identity primary key,
  policy_id      bigint not null references policy(id) on delete cascade,
  full_name      varchar(160) not null check (btrim(full_name) <> ''),
  phone          varchar(30) not null default '',
  -- the checklist as it was when they sent it, with what they confirmed: [{"text", "needsDocument", "confirmed"}]
  criteria       jsonb not null default '[]',
  status         varchar(10) not null default 'PENDING' check (status in ('PENDING', 'ACCEPTED', 'REJECTED')),
  reject_reason  varchar(500) not null default '',
  submitted_at   timestamptz not null default now(),
  decided_at     timestamptz,
  decided_by_id  bigint references employee(id)
);
create index policy_join_request_policy on policy_join_request (policy_id, submitted_at desc);

-- the PDFs sent with a request; criterion_index = the checklist point it is for
create table policy_join_document (
  id               bigint generated always as identity primary key,
  request_id       bigint not null references policy_join_request(id) on delete cascade,
  criterion_index  integer not null,
  file_name        varchar(200) not null check (btrim(file_name) <> ''),
  content_type     varchar(100) not null,
  size_bytes       integer not null check (size_bytes > 0),
  data             bytea not null,
  created_at       timestamptz not null default now()
);
create index policy_join_document_request on policy_join_document (request_id);

-- the people covered by a policy: from an accepted request, added by hand, or pasted from Excel
create table policy_member (
  id               bigint generated always as identity primary key,
  policy_id        bigint not null references policy(id) on delete cascade,
  full_name        varchar(160) not null check (btrim(full_name) <> ''),
  phone            varchar(30) not null default '',
  note             varchar(500) not null default '',
  join_request_id  bigint references policy_join_request(id) on delete set null,
  added_by_id      bigint references employee(id),
  added_at         timestamptz not null default now()
);
create index policy_member_policy on policy_member (policy_id, full_name);
