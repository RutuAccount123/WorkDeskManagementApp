package com.decentdecor.workdesk.dto.leave;

import com.decentdecor.workdesk.dto.common.PersonRef;
import java.time.LocalDate;

/**
 * One person's leave summary (Leave dashboard, and the employee's own on Apply leave).
 * paidFrom: 6 months after joining; earned: paid leaves earned up to today; used: paid days waiting or approved;
 * balance: earned - used (what can be asked for now); nextPaidOn: when the next paid leave is earned.
 * unpaidDays and weeklyOffs: approved ones (a half day counts 0.5); waiting: requests still waiting for an answer.
 */
public record LeaveBalanceResponse(PersonRef employee, LocalDate joiningDate, LocalDate paidFrom, int earned, double used,
                                   double balance, LocalDate nextPaidOn, double paidTaken, double unpaidDays, int weeklyOffs,
                                   int waiting) {
}
