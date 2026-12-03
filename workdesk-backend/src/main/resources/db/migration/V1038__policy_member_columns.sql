-- Policy members get columns chosen per policy (add, rename, delete), instead of fixed Phone / Note.
-- Name stays a fixed column. Existing Phone / Note values move into the new fields.
alter table policy add column member_columns jsonb not null default '["Phone", "Note"]';
alter table policy_member add column fields jsonb not null default '{}';
update policy_member set fields = jsonb_strip_nulls(jsonb_build_object('Phone', nullif(phone, ''), 'Note', nullif(note, '')));
alter table policy_member drop column phone;
alter table policy_member drop column note;
