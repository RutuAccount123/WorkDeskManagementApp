package com.decentdecor.workdesk.dto.leave;

/** PUT /api/leave-requests/policy (main admins): paid leave starts paidAfterMonths (0-24) after joining, then paidPerMonth (1-5) each month. */
public record LeavePolicyRequest(Integer paidAfterMonths, Integer paidPerMonth) {
}
