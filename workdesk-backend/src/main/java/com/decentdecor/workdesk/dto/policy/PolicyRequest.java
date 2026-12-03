package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/**
 * Add or edit a policy. Dates: "2026-04-01" or empty. annualAmount: the premium for one year.
 * peopleCount: how many people it covers. reminderEmails: extra people for its reminder emails.
 * Everything except the name is optional.
 */
public record PolicyRequest(
        @NotBlank(message = "Write the policy name")
        @Size(max = 200, message = "Policy name: must be 200 characters or fewer") String policyName,
        @Size(max = 100, message = "Policy Id: must be 100 characters or fewer") String policyNumber,
        @Size(max = 160, message = "Policy branch: must be 160 characters or fewer") String branch,
        String startDate,
        String endDate,
        @DecimalMin(value = "0", message = "1 year amount cannot be negative") BigDecimal annualAmount,
        @Min(value = 0, message = "People cannot be negative") Integer peopleCount,
        @DecimalMin(value = "0", message = "Sum insured cannot be negative") BigDecimal sumInsured,
        @Size(max = 200, message = "Policy holder company name: must be 200 characters or fewer") String holderCompany,
        @Size(max = 160, message = "Policy holder name: must be 160 characters or fewer") String holderName,
        @Size(max = 40, message = "Status: must be 40 characters or fewer") String status,
        /** extra people who get this policy's reminder emails: comma / line separated */
        @Size(max = 1000, message = "Reminder emails: must be 1000 characters or fewer") String reminderEmails,
        /** what employees see on My policies (null = leave as it is) */
        @Size(max = 300, message = "Eligibility: must be 300 characters or fewer") String eligibilityNote,
        @Size(max = 4000, message = "Benefits: must be 4000 characters or fewer") String benefits,
        @Size(max = 4000, message = "When to use: must be 4000 characters or fewer") String whenToUse) {
}
