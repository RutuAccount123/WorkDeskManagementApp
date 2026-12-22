package com.decentdecor.workdesk.dto.leave;

import com.decentdecor.workdesk.dto.common.PersonRef;

/**
 * GET /api/leave-requests/settings: who gives the final approval, whether I am that person, whether I see the
 * "To approve" tab (the approver, or someone chosen as a reporting person), whether I may change the approver
 * (main admins), how many requests wait for my answer, and the leave policy: paid leave starts paidAfterMonths after
 * joining, then paidPerMonth each month.
 */
public record LeaveSettingsResponse(PersonRef approver, boolean iAmApprover, boolean canReview, boolean canChange, long waiting,
                                    int paidAfterMonths, int paidPerMonth) {
}
