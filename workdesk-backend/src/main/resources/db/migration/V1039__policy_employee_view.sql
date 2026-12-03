-- What employees see on "My policies": a one-line eligibility note, the benefits and when to use the policy.
-- An employee sees a policy when a member on it has their name and their employee code (in an "Employee code" column).
alter table policy add column eligibility_note varchar(300) not null default '';
alter table policy add column benefits varchar(4000) not null default '';
alter table policy add column when_to_use varchar(4000) not null default '';
create index policy_member_name on policy_member (lower(full_name));

-- the example, on the sample group health policy
update policy set
  eligibility_note = 'Applicable after 3 months of joining (permanent employees, spouse and 2 children).',
  benefits = E'Hospital bills covered up to Rs. 5,00,000 a year for the family\nCashless treatment at network hospitals\nPre-hospitalisation (30 days) and post-hospitalisation (60 days) expenses\nDay-care procedures and ambulance charges up to Rs. 2,000\nMaternity cover up to Rs. 50,000',
  when_to_use = E'Planned surgery or hospital admission of 24 hours or more\nEmergency admission after an accident or sudden illness\nDay-care procedures (e.g. cataract, dialysis) that need less than 24 hours\nNot for routine OPD visits, glasses or cosmetic treatment',
  member_columns = case when member_columns @> '["Employee code"]'::jsonb then member_columns
                        else '["Employee code"]'::jsonb || member_columns end
where policy_name = 'Group Health Insurance (sample)' and benefits = '';
