package com.decentdecor.workdesk.service.support;

import java.time.LocalDate;

/**
 * Paid leave rules: nothing for the first 6 months after joining; then 1 paid leave on the 6-month date and 1 more on
 * the same date every month. Unused paid leaves add up. Only leaves earned up to today can be used (not next month's).
 * Example: joined 15 Jan 2026 -> 1 on 15 Jul 2026, 2 by 15 Aug 2026, 3 by 15 Sep 2026 ...
 */
public final class PaidLeave {
    public static final int WAIT_MONTHS = 6;

    private PaidLeave() {
    }

    /** The day the first paid leave is earned, or null without a joining date. */
    public static LocalDate from(LocalDate joining) {
        return joining == null ? null : joining.plusMonths(WAIT_MONTHS);
    }

    /** Paid leaves earned up to and including this day. Month k is earned on from(joining).plusMonths(k). */
    public static int earned(LocalDate joining, LocalDate asOf) {
        LocalDate first = from(joining);
        if (first == null) return 0;
        int n = 0;
        while (!first.plusMonths(n).isAfter(asOf)) n++;
        return n;
    }

    /** The day the next paid leave is earned (after asOf), or null without a joining date. */
    public static LocalDate next(LocalDate joining, LocalDate asOf) {
        LocalDate first = from(joining);
        return first == null ? null : first.plusMonths(earned(joining, asOf));
    }
}
