-- "How to claim": several PDF documents per policy (claim form, insurer's guide, ...) instead of one.
-- The files are kept in policy_claim_file; the policy keeps a small list (id, name, size) to show them.
create table policy_claim_file (
  id          bigserial primary key,
  policy_id   bigint       not null references policy(id) on delete cascade,
  file_name   varchar(200) not null,
  size_bytes  int          not null,
  data        bytea        not null,
  uploaded_at timestamptz  not null
);
create index idx_policy_claim_file_policy on policy_claim_file(policy_id);

alter table policy add column claim_files jsonb not null default '[]';

-- move the one PDF each policy may already have
insert into policy_claim_file (policy_id, file_name, size_bytes, data, uploaded_at)
select id, claim_pdf_name, length(claim_pdf), claim_pdf, updated_at from policy
where claim_pdf is not null and claim_pdf_name is not null;

update policy p set claim_files = (
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'fileName', f.file_name, 'sizeBytes', f.size_bytes) order by f.id), '[]'::jsonb)
  from policy_claim_file f where f.policy_id = p.id);

alter table policy drop column claim_pdf;
alter table policy drop column claim_pdf_name;
