-- Policies tab: more demo (dummy) policies, one of each card colour. Dates are relative to the day this runs,
-- so "due soon" and "expired" stay meaningful. Edit or delete them from the Policies page.
insert into policy (policy_name, policy_number, branch, start_date, end_date, annual_amount, people_count, sum_insured,
                    holder_company, holder_name, status)
select v.policy_name, v.policy_number, v.branch, v.start_date, v.end_date, v.annual_amount, v.people_count, v.sum_insured,
       v.holder_company, v.holder_name, v.status
from (values
  ('Fire & Burglary Insurance (demo)',       'FBI/2026/004512', 'Pune - Kharadi',      current_date - 200, current_date + 165, 48000.00,  null::integer, 20000000.00, 'Decent Decor Pvt Ltd', 'Office Admin',   'Active'),
  ('Vehicle Insurance - Tata Ace (demo)',    'VEH/MH12/88421',  'Pune - Wakad',        current_date - 350, current_date + 15,  18500.00,  2,              650000.00,  'Decent Decor Pvt Ltd', 'Transport Head', 'Active'),
  ('Workmen Compensation (demo)',            'WC/2026/11873',   'Mumbai - Andheri',    current_date - 340, current_date + 25,  92000.00,  60,             15000000.00, 'Decent Decor Pvt Ltd', 'HR Manager',     'Active'),
  ('Contractor All Risk - Site A (demo)',    'CAR/2025/00977',  'Pune - Hinjewadi',    current_date - 400, current_date - 35,  65000.00,  null::integer, 30000000.00, 'Decent Decor Pvt Ltd', 'Project Head',   'Expired'),
  ('Office Equipment Insurance (demo)',      'OEI/2025/30211',  'Pune - Shivajinagar', current_date - 300, current_date + 65,  12000.00,  null::integer, 1500000.00,  'Decent Decor Pvt Ltd', 'Office Admin',   'Cancelled'),
  ('Personal Accident - Site Staff (demo)',  'PA/2026/55102',   'Pune - Baner',        current_date - 30,  current_date + 335, 36000.00,  40,             4000000.00,  'Decent Decor Pvt Ltd', 'HR Manager',     'Renewed'),
  ('Marine Transit Cover (demo)',            'MTC/OPEN/2207',   'Mumbai - Fort',       null::date,         null::date,         21000.00,  null::integer, 2500000.00,  'Decent Decor Pvt Ltd', 'Purchase Head',  'Active')
) as v(policy_name, policy_number, branch, start_date, end_date, annual_amount, people_count, sum_insured,
       holder_company, holder_name, status)
where not exists (select 1 from policy p where p.policy_number = v.policy_number);
