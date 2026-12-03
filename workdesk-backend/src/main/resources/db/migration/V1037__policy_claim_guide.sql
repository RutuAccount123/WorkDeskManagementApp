-- "How to claim" for each policy: the claim steps, the documents needed, and optionally the insurer's own PDF.
-- Shown from the policy page and shared as a PDF.
alter table policy add column claim_steps jsonb not null default '[]';
alter table policy add column claim_documents jsonb not null default '[]';
alter table policy add column claim_pdf_name varchar(200);
alter table policy add column claim_pdf bytea;

-- an example on the sample group health policy
update policy set
  claim_steps = '[
    "Inform the insurer / TPA within 24 hours of an emergency admission, or 48 hours before a planned admission. Call the helpline on the health card.",
    "Cashless: go to a network hospital, show the health card and a photo ID at the TPA / insurance desk. The hospital sends the pre-authorisation form.",
    "Wait for the approval from the TPA. The hospital bills the insurer directly; pay only items that are not covered.",
    "Reimbursement (non-network hospital): pay the bills, collect every original document at discharge.",
    "Fill the claim form, sign it and attach all the documents below. Send it to the TPA within 30 days of discharge.",
    "Track the claim with the claim number. The money is paid to the bank account given in the claim form."
  ]'::jsonb,
  claim_documents = '[
    "Claim form, filled and signed",
    "Health card / policy copy",
    "Photo ID of the patient (Aadhaar / PAN)",
    "Discharge summary",
    "Final hospital bill with itemised breakup and payment receipts",
    "All investigation reports (lab, X-ray, scans) and pharmacy bills with prescriptions",
    "Doctor''s first consultation note",
    "Cancelled cheque or bank details (for reimbursement)",
    "FIR / MLC copy (only for accident cases)"
  ]'::jsonb
where policy_name = 'Group Health Insurance (sample)' and claim_steps = '[]'::jsonb;
