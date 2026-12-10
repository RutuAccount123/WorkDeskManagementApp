package com.decentdecor.workdesk.dto.leave;

import com.decentdecor.workdesk.dto.common.PersonRef;
import java.time.LocalDate;
import java.util.List;

/**
 * GET /api/leave-requests/year: one person's leave record for a year, with a row for every month.
 * holidays: office holidays in the year; paidEarned: paid leaves earned in the year (1 a month from 6 months after
 * joining); paidTaken, unpaidDays, weeklyOffs: approved leave days in the year (Sundays and holidays not counted);
 * leaveDays: all three together (a half day counts 0.5); balanceNow: paid leave available today (waiting requests not counted).
 */
public record LeaveYearResponse(PersonRef employee, int year, LocalDate joiningDate, LocalDate paidFrom, int holidays,
                                int paidEarned, double paidTaken, double unpaidDays, int weeklyOffs, double leaveDays,
                                double balanceNow, List<Month> months) {

    /**
     * month 1..12. beforeJoining: the whole month is before the joining date; future: the month has not started.
     * balanceEnd: paid leave left at the end of the month (earned so far - paid days taken so far).
     */
    public record Month(int month, boolean beforeJoining, boolean future, int holidays, int paidEarned, double paidTaken,
                        double unpaidDays, int weeklyOffs, double balanceEnd) {
    }
}
