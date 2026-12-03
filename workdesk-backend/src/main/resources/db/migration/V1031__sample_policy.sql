-- Policies tab: one sample (dummy) policy so the page is not empty. Edit or delete it from the Policies page.
insert into policy (policy_name, policy_number, branch, start_date, end_date, annual_amount, people_count, sum_insured,
                    holder_company, holder_name, status)
values ('Group Health Insurance (sample)', 'GHI/2026/000123', 'Pune - Shivajinagar', date '2026-04-01', date '2027-03-31',
        125000.00, 25, 5000000.00, 'Decent Decor Pvt Ltd', 'Office Admin', 'Active');
