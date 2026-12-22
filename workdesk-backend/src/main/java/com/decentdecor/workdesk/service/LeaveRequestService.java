package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.leave.LeaveApplyRequest;
import com.decentdecor.workdesk.dto.leave.LeaveBalanceResponse;
import com.decentdecor.workdesk.dto.leave.LeaveRequestResponse;
import com.decentdecor.workdesk.dto.leave.LeaveSettingsResponse;
import com.decentdecor.workdesk.dto.leave.LeaveYearResponse;
import com.decentdecor.workdesk.entity.Employee;
import com.decentdecor.workdesk.entity.EmployeeLeave;
import com.decentdecor.workdesk.entity.Holiday;
import com.decentdecor.workdesk.entity.LeaveRequest;
import com.decentdecor.workdesk.entity.LeaveSetting;
import com.decentdecor.workdesk.entity.enums.NotificationType;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.exception.ForbiddenException;
import com.decentdecor.workdesk.exception.NotFoundException;
import com.decentdecor.workdesk.mapper.EmployeeMapper;
import com.decentdecor.workdesk.repository.EmployeeLeaveRepository;
import com.decentdecor.workdesk.repository.EmployeeRepository;
import com.decentdecor.workdesk.repository.HolidayRepository;
import com.decentdecor.workdesk.repository.LeaveRequestRepository;
import com.decentdecor.workdesk.repository.LeaveSettingRepository;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.support.PaidLeave;
import com.decentdecor.workdesk.service.support.People;
import com.decentdecor.workdesk.util.OfficeTime;
import com.decentdecor.workdesk.util.Texts;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Leave requests.
 *  - anyone applies for their own leave (today or later) with a reason and chooses their reporting person
 *  - step 1: the reporting person approves or rejects (a rejection ends the request)
 *  - step 2: the one leave approver chosen by a main admin sees every request and, once the reporting person has
 *    approved, approves or rejects it; approving adds the leave (it then shows on the person's calendar and My work
 *    like any leave). If the reporting person is the approver, there is only step 2.
 *  - everyone is told by a Work Desk notification (no emails); the employee sees each answer in Work Desk
 *  - types: PAID (see PaidLeave: needs the joining date, starts 6 months after it, 1 a month, only leaves earned up to
 *    today), UNPAID, and WEEKLY_OFF (one day, one a week; that week's Sunday becomes a working day)
 *  - leave days do not count Sundays or the office holidays
 *  - the employee can cancel a request while it waits
 */
@Service
public class LeaveRequestService {
    private static final long MAX_DAYS = 366;
    private static final Set<String> HALVES = Set.of("FIRST", "SECOND");
    private static final Set<String> TYPES = Set.of(LeaveRequest.PAID, LeaveRequest.UNPAID, LeaveRequest.WEEKLY_OFF);
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    private final LeaveRequestRepository requests;
    private final LeaveSettingRepository settings;
    private final EmployeeRepository employees;
    private final EmployeeLeaveRepository leaves;
    private final HolidayRepository holidays;
    private final LeaveService leaveService;
    private final NotificationService notifications;
    private final People people;
    private final EmployeeMapper mapper;
    private final OfficeTime time;

    public LeaveRequestService(LeaveRequestRepository requests, LeaveSettingRepository settings, EmployeeRepository employees, EmployeeLeaveRepository leaves,
                               HolidayRepository holidays, LeaveService leaveService, NotificationService notifications,
                               People people, EmployeeMapper mapper, OfficeTime time) {
        this.requests = requests;
        this.settings = settings;
        this.employees = employees;
        this.leaves = leaves;
        this.holidays = holidays;
        this.leaveService = leaveService;
        this.notifications = notifications;
        this.people = people;
        this.mapper = mapper;
        this.time = time;
    }

    // ------------------------------------------------------------ settings

    @Transactional(readOnly = true)
    public LeaveSettingsResponse settings(CurrentUser user) {
        Employee me = people.me(user);
        Employee approver = activeApprover();
        boolean mine = approver != null && approver.getId().equals(me.getId());
        boolean reviewer = mine || requests.existsByReportingId(me.getId());
        long waiting = (mine ? requests.countWaitingForApprover() : 0) + requests.countWaitingForReporting(me.getId());
        PaidLeave p = policy();
        return new LeaveSettingsResponse(approver == null ? null : mapper.toRef(approver), mine, reviewer, me.isFullAdmin(), waiting,
                p.afterMonths(), p.perMonth());
    }

    /** Main admins set the leave policy for everyone (Settings). It applies at once to every balance. */
    @Transactional
    public LeaveSettingsResponse changePolicy(CurrentUser user, Integer paidAfterMonths, Integer paidPerMonth) {
        people.requireAdmin(user);
        if (paidAfterMonths == null || paidAfterMonths < 0 || paidAfterMonths > 24) {
            throw new BadRequestException("Paid leave can start 0 to 24 months after joining");
        }
        if (paidPerMonth == null || paidPerMonth < 1 || paidPerMonth > 5) throw new BadRequestException("Choose 1 to 5 paid leaves a month");
        LeaveSetting s = row();
        s.setPaidAfterMonths(paidAfterMonths.shortValue());
        s.setPaidPerMonth(paidPerMonth.shortValue());
        settings.save(s);
        return settings(user);
    }

    /** The leave policy in force (main admins set it in Settings). */
    private PaidLeave policy() {
        return settings.findById(LeaveSetting.ID).map(r -> new PaidLeave(r.getPaidAfterMonths(), r.getPaidPerMonth())).orElse(PaidLeave.DEFAULT);
    }

    /**
     * Main admins choose the person who receives and decides every leave request. A newly chosen approver gets a
     * Work Desk notification.
     */
    @Transactional
    public LeaveSettingsResponse changeApprover(CurrentUser user, Long approverId) {
        Employee me = people.requireAdmin(user);
        LeaveSetting s = row();
        Employee before = s.getApprover();
        if (approverId == null) {
            s.setApprover(null);
        } else {
            Employee a = people.get(approverId);
            if (!a.isActive()) throw new BadRequestException("Choose an active person");
            s.setApprover(a);
        }
        settings.save(s);
        Employee now = s.getApprover();
        if (now != null && (before == null || !before.getId().equals(now.getId()))) {
            // waiting requests move to the new approver, so the old one is not left with requests they cannot answer
            List<LeaveRequest> waiting = requests.findByStatus(LeaveRequest.PENDING);
            waiting.forEach(r -> r.setApprover(now));
            String what = me.getFullName() + " made you the leave approver. Leave requests come to you for the final approval after the reporting person approves."
                    + (waiting.isEmpty() ? "" : " " + (waiting.size() == 1 ? "1 waiting request is" : waiting.size() + " waiting requests are")
                    + " now with you in Leave -> To approve.");
            notifications.send(now, null, NotificationType.LEAVE_REQUEST, what);
        }
        return settings(user);
    }

    // ------------------------------------------------------------ the employee

    @Transactional(readOnly = true)
    public List<LeaveRequestResponse> mine(CurrentUser user) {
        Employee me = people.me(user);
        return requests.findByEmployeeIdOrderByCreatedAtDesc(me.getId()).stream().map(this::toResponse).toList();
    }

    @Transactional
    public LeaveRequestResponse apply(CurrentUser user, LeaveApplyRequest req) {
        Employee me = people.me(user);
        Employee approver = activeApprover();
        if (approver == null) throw new BadRequestException("No leave approver is set yet. Ask an admin to choose one in Leave");
        Employee reporting = people.get(req.reportingId());
        if (reporting.getId().equals(me.getId())) throw new BadRequestException("Choose your reporting person, not yourself");
        if (!reporting.isActive()) throw new BadRequestException("Choose an active person as your reporting person");
        Employee handover = people.get(req.handoverId());
        if (handover.getId().equals(me.getId())) throw new BadRequestException("Choose someone else to take over your work, not yourself");
        if (!handover.isActive()) throw new BadRequestException("Choose an active person to take over your work");
        String type = Texts.trimToEmpty(req.leaveType()).toUpperCase(Locale.ROOT);
        if (!TYPES.contains(type)) throw new BadRequestException("Choose the type of leave: paid leave, unpaid leave or weekly off");
        LocalDate start = OfficeTime.parseDate(req.startDate(), "first day");
        LocalDate end = OfficeTime.parseDate(req.endDate(), "last day");
        if (end.isBefore(start)) throw new BadRequestException("The last day of leave must be on or after the first day");
        if (start.isBefore(time.today())) throw new BadRequestException("Leave starts today or later");
        if (ChronoUnit.DAYS.between(start, end) + 1 > MAX_DAYS) throw new BadRequestException("A leave can be at most 366 days");
        int days = leaveDays(start, end);
        if (days == 0) throw new BadRequestException("These days are all Sundays or holidays, so no leave is needed");
        String half = Texts.trimToEmpty(req.halfDay()).toUpperCase(Locale.ROOT);
        if (!half.isEmpty()) {
            if (!HALVES.contains(half)) throw new BadRequestException("Choose the first half or the second half of the day");
            if (LeaveRequest.WEEKLY_OFF.equals(type)) throw new BadRequestException("A weekly off is a full day; half days are for paid or unpaid leave");
            if (!start.equals(end)) throw new BadRequestException("A half day is one day. Choose one day");
        }
        double amount = half.isEmpty() ? days : 0.5;
        if (!leaves.findTouchingFor(me.getId(), start, end).isEmpty()) {
            throw new BadRequestException("You already have leave on some of these days");
        }
        if (!requests.findPendingTouching(me.getId(), start, end).isEmpty()) {
            throw new BadRequestException("You already asked for leave on some of these days. Wait for the answer or cancel that request");
        }
        List<LeaveRequest> live = requests.findLiveFor(me.getId());
        if (LeaveRequest.WEEKLY_OFF.equals(type)) checkWeeklyOff(start, end, live);
        if (LeaveRequest.PAID.equals(type)) checkPaid(me, amount, live);
        LeaveRequest r = new LeaveRequest();
        r.setLeaveType(type);
        r.setEmployee(me);
        r.setStartDate(start);
        r.setEndDate(end);
        r.setDays(days);
        r.setHalfDay(half.isEmpty() ? null : half);
        r.setReason(req.reason().trim());
        r.setApprover(approver);
        r.setReporting(reporting);
        r.setHandover(handover);
        boolean twoSteps = !reporting.getId().equals(approver.getId());
        r.setReportingStatus(twoSteps ? LeaveRequest.PENDING : null);
        r.setCreatedAt(time.now());
        r = requests.save(r);

        String what = me.getFullName() + " asked for " + typeName(type) + ": " + range(r) + " (" + plural(r) + "). Work handed over to " + handover.getFullName() + ". Reason: " + r.getReason();
        // both see it at once (Leave -> To approve): the reporting person answers first, then the approver.
        // The handover person does not see the request; they are told only when the leave is approved.
        notifications.send(twoSteps ? reporting : approver, null, NotificationType.LEAVE_REQUEST, what);
        if (twoSteps) {
            notifications.send(approver, null, NotificationType.LEAVE_REQUEST, what + " Waiting for " + reporting.getFullName()
                    + " (reporting person) to approve it first; then it comes to you for the final approval.");
        }
        return toResponse(r);
    }

    @Transactional
    public LeaveRequestResponse cancel(CurrentUser user, Long id) {
        Employee me = people.me(user);
        LeaveRequest r = requests.findById(id).filter(x -> x.getEmployee().getId().equals(me.getId()))
                .orElseThrow(() -> NotFoundException.of("Leave request"));
        if (!LeaveRequest.PENDING.equals(r.getStatus())) throw new BadRequestException("Only a waiting request can be cancelled");
        r.setStatus(LeaveRequest.CANCELLED);
        r.setDecidedAt(time.now());
        return toResponse(r);
    }

    // ------------------------------------------------------------ leave types and balances

    /** A weekly off is one day, not a Sunday or holiday, and at most one a week (Monday to Sunday). */
    private void checkWeeklyOff(LocalDate start, LocalDate end, List<LeaveRequest> live) {
        if (!start.equals(end)) throw new BadRequestException("A weekly off is one day. Choose one day");
        LocalDate sunday = start.with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY));
        boolean taken = live.stream().anyMatch(x -> LeaveRequest.WEEKLY_OFF.equals(x.getLeaveType()) && sunday.equals(x.getWorkingSunday()));
        if (taken) throw new BadRequestException("You already have a weekly off in this week (Monday to Sunday). Only one a week");
    }

    /** Paid leave: needs the joining date, starts 6 months after it, and only leaves earned up to today count. */
    private void checkPaid(Employee me, double days, List<LeaveRequest> live) {
        LocalDate joining = me.getJoiningDate();
        if (joining == null) {
            throw new BadRequestException("Your joining date is not saved yet, so paid leave cannot be counted. Ask an admin to add it in Leave → Leave dashboard");
        }
        LocalDate today = time.today();
        LocalDate from = policy().from(joining);
        if (today.isBefore(from)) {
            throw new BadRequestException("Paid leave starts " + policy().afterMonths() + " months after joining: from " + DAY.format(from) + ". Choose unpaid leave or a weekly off");
        }
        double balance = policy().earned(joining, today) - paidUsed(live);
        if (days > balance) {
            throw new BadRequestException("You have " + plural(Math.max(balance, 0)) + " of paid leave now, and this needs " + plural(days)
                    + ". Next month's paid leave cannot be taken early. Ask for fewer days, or choose unpaid leave");
        }
    }

    private static double paidUsed(List<LeaveRequest> live) {
        return live.stream().filter(x -> LeaveRequest.PAID.equals(x.getLeaveType())).mapToDouble(LeaveRequest::amount).sum();
    }

    /** My own leave summary (Apply leave). */
    @Transactional(readOnly = true)
    public LeaveBalanceResponse myBalance(CurrentUser user) {
        Employee me = people.me(user);
        return balance(me, requests.findByEmployeeIdOrderByCreatedAtDesc(me.getId()));
    }

    /** Leave dashboard: everyone's joining date and leave summary. Main admins and the leave approver. */
    @Transactional(readOnly = true)
    public List<LeaveBalanceResponse> dashboard(CurrentUser user) {
        Employee me = people.me(user);
        if (!me.isFullAdmin() && !isApprover(me)) throw new ForbiddenException("Only main admins and the leave approver see the leave dashboard");
        Map<Long, List<LeaveRequest>> byPerson = requests.findAll().stream()
                .collect(Collectors.groupingBy(x -> x.getEmployee().getId()));
        return employees.findByActiveTrue().stream()
                .sorted(Comparator.comparing(Employee::getFullName, String.CASE_INSENSITIVE_ORDER))
                .map(e -> balance(e, byPerson.getOrDefault(e.getId(), List.of())))
                .toList();
    }

    /** Main admins and the leave approver save an employee's joining date (empty removes it). */
    @Transactional
    public LeaveBalanceResponse setJoiningDate(CurrentUser user, Long employeeId, String date) {
        Employee me = people.me(user);
        if (!me.isFullAdmin() && !isApprover(me)) throw new ForbiddenException("Only main admins and the leave approver can save the joining date");
        Employee e = people.get(employeeId);
        String text = Texts.trimToEmpty(date);
        LocalDate joining = text.isEmpty() ? null : OfficeTime.parseDate(text, "joining date");
        if (joining != null && joining.isAfter(time.today())) throw new BadRequestException("The joining date cannot be in the future");
        e.setJoiningDate(joining);
        return balance(e, requests.findByEmployeeIdOrderByCreatedAtDesc(e.getId()));
    }

    /**
     * One person's leave record for a year, month by month. Anyone sees their own; main admins and the leave approver
     * see anyone's.
     */
    @Transactional(readOnly = true)
    public LeaveYearResponse year(CurrentUser user, Long employeeId, Integer year) {
        Employee me = people.me(user);
        Employee e = me;
        if (employeeId != null && !employeeId.equals(me.getId())) {
            if (!me.isFullAdmin() && !isApprover(me)) throw new ForbiddenException("You can see only your own leave record");
            e = people.get(employeeId);
        }
        LocalDate today = time.today();
        int y = year == null ? today.getYear() : year;
        if (y < 2000 || y > 2100) throw new BadRequestException("Choose a year between 2000 and 2100");
        LocalDate jan1 = LocalDate.of(y, 1, 1);
        LocalDate dec31 = LocalDate.of(y, 12, 31);
        LocalDate joining = e.getJoiningDate();

        Set<LocalDate> yearHolidays = holidays.findByHolidayDateBetweenOrderByHolidayDateAsc(jan1, dec31).stream()
                .map(Holiday::getHolidayDate).collect(Collectors.toSet());
        // every approved leave day (Sundays and holidays not counted), by type
        List<LeaveRequest> approved = requests.findByEmployeeIdOrderByCreatedAtDesc(e.getId()).stream()
                .filter(x -> LeaveRequest.APPROVED.equals(x.getStatus())).toList();
        Map<LocalDate, Double> paidDays = new java.util.HashMap<>();   // day -> 1, or 0.5 for a half day
        double[] paid = new double[13], unpaid = new double[13];
        int[] offs = new int[13], hol = new int[13], earned = new int[13];
        for (LeaveRequest x : approved) {
            if (LeaveRequest.WEEKLY_OFF.equals(x.getLeaveType())) {
                if (x.getStartDate().getYear() == y) offs[x.getStartDate().getMonthValue()]++;
                continue;
            }
            Set<LocalDate> off = holidays.findByHolidayDateBetweenOrderByHolidayDateAsc(x.getStartDate(), x.getEndDate()).stream()
                    .map(Holiday::getHolidayDate).collect(Collectors.toSet());
            for (LocalDate d = x.getStartDate(); !d.isAfter(x.getEndDate()); d = d.plusDays(1)) {
                if (d.getDayOfWeek() == DayOfWeek.SUNDAY || off.contains(d)) continue;
                boolean isPaid = LeaveRequest.PAID.equals(x.getLeaveType());
                double part = x.getHalfDay() != null ? 0.5 : 1;
                if (isPaid) paidDays.merge(d, part, Double::sum);
                if (d.getYear() != y) continue;
                if (isPaid) paid[d.getMonthValue()] += part;
                else unpaid[d.getMonthValue()] += part;
            }
        }
        for (LocalDate h : yearHolidays) hol[h.getMonthValue()]++;
        List<LeaveYearResponse.Month> months = new ArrayList<>();
        int sumEarned = 0, sumOffs = 0;
        double sumPaid = 0, sumUnpaid = 0;
        for (int m = 1; m <= 12; m++) {
            LocalDate first = LocalDate.of(y, m, 1);
            LocalDate last = first.withDayOfMonth(first.lengthOfMonth());
            earned[m] = policy().earned(joining, last) - policy().earned(joining, first.minusDays(1));
            LocalDate end = last;
            double balanceEnd = policy().earned(joining, end) - paidDays.entrySet().stream()
                    .filter(d -> !d.getKey().isAfter(end)).mapToDouble(Map.Entry::getValue).sum();
            boolean before = joining != null && last.isBefore(joining);
            months.add(new LeaveYearResponse.Month(m, before, first.isAfter(today), hol[m], earned[m], paid[m], unpaid[m], offs[m], balanceEnd));
            sumEarned += earned[m]; sumPaid += paid[m]; sumUnpaid += unpaid[m]; sumOffs += offs[m];
        }
        double balanceNow = policy().earned(joining, today) - paidDays.values().stream().mapToDouble(Double::doubleValue).sum();   // approved paid days, past and coming
        return new LeaveYearResponse(mapper.toRef(e), y, joining, policy().from(joining), yearHolidays.size(), sumEarned,
                sumPaid, sumUnpaid, sumOffs, sumPaid + sumUnpaid + sumOffs, balanceNow, months);
    }

    private LeaveBalanceResponse balance(Employee e, List<LeaveRequest> all) {
        LocalDate today = time.today();
        LocalDate joining = e.getJoiningDate();
        List<LeaveRequest> live = all.stream().filter(x -> LeaveRequest.PENDING.equals(x.getStatus()) || LeaveRequest.APPROVED.equals(x.getStatus())).toList();
        int earned = policy().earned(joining, today);
        double used = paidUsed(live);
        double approvedDays = 0, unpaid = 0;
        int weeklyOffs = 0, waiting = 0;
        for (LeaveRequest x : all) {
            if (LeaveRequest.PENDING.equals(x.getStatus())) waiting++;
            if (!LeaveRequest.APPROVED.equals(x.getStatus())) continue;
            switch (x.getLeaveType()) {
                case LeaveRequest.PAID -> approvedDays += x.amount();
                case LeaveRequest.WEEKLY_OFF -> weeklyOffs++;
                default -> unpaid += x.amount();
            }
        }
        return new LeaveBalanceResponse(mapper.toRef(e), joining, policy().from(joining), earned, used, earned - used,
                policy().next(joining, today), approvedDays, unpaid, weeklyOffs, waiting);
    }

    private static String typeName(String type) {
        return switch (type) {
            case LeaveRequest.PAID -> "paid leave";
            case LeaveRequest.WEEKLY_OFF -> "a weekly off";
            default -> "unpaid leave";
        };
    }

    private static String capital(String s) {
        String t = s.startsWith("a ") ? s.substring(2) : s;
        return Character.toUpperCase(t.charAt(0)) + t.substring(1);
    }

    // ------------------------------------------------------------ the reporting person and the approver

    /**
     * Requests I answer, waiting ones first: the leave approver sees every request; a reporting person sees the
     * requests where they were chosen.
     */
    @Transactional(readOnly = true)
    public List<LeaveRequestResponse> toApprove(CurrentUser user) {
        Employee me = people.me(user);
        boolean approver = isApprover(me);
        List<LeaveRequest> list = approver ? requests.findAllByOrderByCreatedAtDesc()
                : requests.findByReportingIdOrderByCreatedAtDesc(me.getId());
        if (!approver && list.isEmpty()) throw new ForbiddenException("Only the leave approver and reporting persons can see leave requests");
        return list.stream()
                .sorted(Comparator.comparing((LeaveRequest r) -> !waitsFor(r, me, approver)))
                .map(this::toResponse).toList();
    }

    /** The reporting person answers first; after their approval the leave approver gives the final answer. */
    @Transactional
    public LeaveRequestResponse decide(CurrentUser user, Long id, boolean approve, String note) {
        Employee me = people.me(user);
        boolean approver = isApprover(me);
        LeaveRequest r = requests.findById(id).orElseThrow(() -> NotFoundException.of("Leave request"));
        boolean reporting = r.getReporting() != null && r.getReporting().getId().equals(me.getId());
        if (!approver && !reporting) throw new ForbiddenException("Only the leave approver and the reporting person can answer this request");
        if (!LeaveRequest.PENDING.equals(r.getStatus())) {
            throw new BadRequestException(LeaveRequest.CANCELLED.equals(r.getStatus()) ? "This request was cancelled" : "This request is already decided");
        }
        String cleanNote = Texts.trimToEmpty(note);
        if (r.waitsForReporting()) {
            if (!reporting) {
                throw new BadRequestException("Waiting for " + r.getReporting().getFullName() + " (reporting person) to approve it first");
            }
            return reportingAnswer(r, me, approve, cleanNote);
        }
        if (!approver) throw new BadRequestException("You already approved it; the leave approver gives the final answer");

        Employee who = r.getEmployee();
        if (approve) {
            EmployeeLeave l = leaveService.addApproved(who, me, r.getStartDate(), r.getEndDate(),
                    capital(typeName(r.getLeaveType())) + (r.getHalfDay() == null ? "" : " (half day, " + r.getHalfDay().toLowerCase(Locale.ROOT) + " half)")
                            + ": " + r.getReason(), r.getHalfDay());
            // adding the leave removes repeating copies, which clears the loaded rows: load them again
            r = requests.findById(id).orElseThrow();
            who = people.get(r.getEmployee().getId());
            me = people.me(user);
            r.setLeave(leaves.findById(l.getId()).orElseThrow());
        }
        r.setStatus(approve ? LeaveRequest.APPROVED : LeaveRequest.REJECTED);
        r.setDecidedBy(me);
        r.setDecidedAt(time.now());
        r.setDecisionNote(cleanNote);

        String what = "Your leave " + range(r) + " (" + plural(r) + ") was " + (approve ? "approved" : "rejected")
                + " by " + me.getFullName() + "." + (cleanNote.isEmpty() ? "" : " Note: " + cleanNote);
        // the employee sees the answer in Work Desk (notification and Leave -> My requests)
        notifications.send(who, null, NotificationType.LEAVE_DECIDED, what);
        if (approve && r.getHandover() != null && r.getHandover().isActive()) {
            notifications.send(r.getHandover(), null, NotificationType.LEAVE_HANDOVER, who.getFullName() + " is on " + typeName(r.getLeaveType())
                    + " " + range(r) + " (" + plural(r) + ") and handed their work over to you. Please take care of it while they are away.");
        }
        return toResponse(r);
    }

    /** Step 1. A rejection ends the request; an approval sends it on to the leave approver. */
    private LeaveRequestResponse reportingAnswer(LeaveRequest r, Employee me, boolean approve, String note) {
        Instant now = time.now();
        r.setReportingStatus(approve ? LeaveRequest.APPROVED : LeaveRequest.REJECTED);
        r.setReportingDecidedAt(now);
        r.setReportingNote(note);
        Employee who = r.getEmployee();
        String noteText = note.isEmpty() ? "" : " Note: " + note;
        if (approve) {
            notifications.send(who, null, NotificationType.LEAVE_DECIDED, "Your leave " + range(r) + " (" + plural(r)
                    + ") was approved by " + me.getFullName() + " (reporting person). It now waits for the final approval." + noteText);
            Employee approver = activeApprover();
            if (approver != null) {
                notifications.send(approver, null, NotificationType.LEAVE_REQUEST, who.getFullName() + " asked for leave: " + range(r)
                        + " (" + plural(r) + "). Approved by " + me.getFullName() + " (reporting person); waiting for your approval. Reason: " + r.getReason());
            }
        } else {
            r.setStatus(LeaveRequest.REJECTED);
            r.setDecidedBy(me);
            r.setDecidedAt(now);
            r.setDecisionNote(note);
            notifications.send(who, null, NotificationType.LEAVE_DECIDED, "Your leave " + range(r) + " (" + plural(r)
                    + ") was rejected by " + me.getFullName() + " (reporting person)." + noteText);
        }
        return toResponse(r);
    }

    /** Whether this request waits for my answer. */
    private static boolean waitsFor(LeaveRequest r, Employee me, boolean approver) {
        if (!LeaveRequest.PENDING.equals(r.getStatus())) return false;
        if (r.waitsForReporting()) return r.getReporting() != null && r.getReporting().getId().equals(me.getId());
        return approver;
    }

    // ------------------------------------------------------------ helpers

    /** Days from start to end, both included, without Sundays and office holidays. */
    int leaveDays(LocalDate start, LocalDate end) {
        Set<LocalDate> off = holidays.findByHolidayDateBetweenOrderByHolidayDateAsc(start, end).stream()
                .map(Holiday::getHolidayDate).collect(Collectors.toSet());
        int n = 0;
        for (LocalDate d = start; !d.isAfter(end); d = d.plusDays(1)) {
            if (d.getDayOfWeek() != DayOfWeek.SUNDAY && !off.contains(d)) n++;
        }
        return n;
    }

    private boolean isApprover(Employee me) {
        Employee approver = activeApprover();
        return approver != null && approver.getId().equals(me.getId());
    }

    private Employee activeApprover() {
        Employee a = row().getApprover();
        return a != null && a.isActive() ? a : null;
    }

    private LeaveSetting row() {
        return settings.findById(LeaveSetting.ID).orElseGet(LeaveSetting::new);
    }

    private static String plural(double days) {
        if (days == 0.5) return "half a day";
        String n = days == Math.floor(days) ? String.valueOf((long) days) : String.valueOf(days);
        return n + (days == 1 ? " day" : " days");
    }

    /** "2 days", or "half a day (first half)". */
    private static String plural(LeaveRequest r) {
        return r.getHalfDay() == null ? plural(r.getDays()) : "half a day (" + r.getHalfDay().toLowerCase(Locale.ROOT) + " half)";
    }

    static String range(LeaveRequest r) {
        return r.getStartDate().equals(r.getEndDate()) ? DAY.format(r.getStartDate())
                : DAY.format(r.getStartDate()) + " to " + DAY.format(r.getEndDate());
    }

    private LeaveRequestResponse toResponse(LeaveRequest r) {
        return new LeaveRequestResponse(r.getId(), mapper.toRef(r.getEmployee()), r.getStartDate(), r.getEndDate(), r.amount(),
                r.getReason(), r.getStatus(), r.getApprover() == null ? null : mapper.toRef(r.getApprover()),
                r.getDecidedBy() == null ? null : mapper.toRef(r.getDecidedBy()), r.getDecidedAt(), r.getDecisionNote(),
                r.getCreatedAt(), r.getReporting() == null ? null : mapper.toRef(r.getReporting()), r.getReportingStatus(),
                r.getReportingDecidedAt(), r.getReportingNote(), step(r), r.getLeaveType(), r.getWorkingSunday(), r.getHalfDay(),
                r.getHandover() == null ? null : mapper.toRef(r.getHandover()));
    }

    private static String step(LeaveRequest r) {
        if (!LeaveRequest.PENDING.equals(r.getStatus())) return null;
        return r.waitsForReporting() ? "REPORTING" : "APPROVER";
    }
}
