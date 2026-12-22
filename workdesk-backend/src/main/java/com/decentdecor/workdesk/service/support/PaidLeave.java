package com.decentdecor.workdesk.service.support;

import java.time.LocalDate;

/**
 * Paid leave rules (the leave policy main admins set in Settings): nothing for the first afterMonths months after
 * joining; then perMonth paid leaves on that date and perMonth more on the same date every month. Unused paid leaves add
 * up. Only leaves earned up to today can be used (not next month's).
 * Example with 6 and 1: joined 15 Jan 2026 -> 1 on 15 Jul 2026, 2 by 15 Aug 2026, 3 by 15 Sep 2026 ...
 */
public record PaidLeave(int afterMonths, int perMonth) {
    /** The policy until main admins change it. */
    public static final PaidLeave DEFAULT = new PaidLeave(6, 1);

    /** The day the first paid leave is earned, or null without a joining date. */
    public LocalDate from(LocalDate joining) {
        return joining == null ? null : joining.plusMonths(afterMonths);
    }

    /** Paid leaves earned up to and including this day. Month k is earned on from(joining).plusMonths(k). */
    public int earned(LocalDate joining, LocalDate asOf) {
        LocalDate first = from(joining);
        if (first == null) return 0;
        int n = 0;
        while (!first.plusMonths(n).isAfter(asOf)) n++;
        return n * perMonth;
    }

    /** The day the next paid leave is earned (after asOf), or null without a joining date. */
    public LocalDate next(LocalDate joining, LocalDate asOf) {
        LocalDate first = from(joining);
        if (first == null) return null;
        int n = 0;
        while (!first.plusMonths(n).isAfter(asOf)) n++;
        return first.plusMonths(n);
    }
}
