package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.policy.PolicyReminderResponse;
import com.decentdecor.workdesk.dto.policy.PolicyReminderSettings;
import com.decentdecor.workdesk.entity.Policy;
import com.decentdecor.workdesk.entity.PolicyReminder;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.repository.PolicyReminderRepository;
import com.decentdecor.workdesk.repository.PolicyRepository;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.support.Emails;
import com.decentdecor.workdesk.service.support.Mailer;
import com.decentdecor.workdesk.service.support.People;
import com.decentdecor.workdesk.util.OfficeTime;
import com.decentdecor.workdesk.util.Texts;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.TreeSet;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Policy reminders. Settings (for all policies): remind N days before the due (end) date, e.g. 30, 15 and 8,
 * and when the policy has expired. Each reminder shows on the Policies page (Notifications tab) and is emailed
 * to the people in the settings plus the people on that policy.
 *
 * Each reminder is sent once per end date: a later run only sends the next closer one. A policy added late
 * (e.g. 10 days before its end) gets just the closest reminder that applies (here the 15-day one), not all of them.
 * Cancelled policies and policies without an end date get no reminders. A new end date (renewal) starts again.
 * Main admins only.
 */
@Service
public class PolicyReminderService {
    private static final String KEY_DAYS = "policy.reminder_days";
    private static final String KEY_ON_EXPIRY = "policy.remind_on_expiry";
    private static final String KEY_EMAILS = "policy.reminder_emails";
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    private final PolicyRepository policies;
    private final PolicyReminderRepository reminders;
    private final JdbcTemplate jdbc;
    private final Mailer mailer;
    private final People people;
    private final OfficeTime time;
    private final TransactionTemplate tx;

    public PolicyReminderService(PolicyRepository policies, PolicyReminderRepository reminders, JdbcTemplate jdbc,
                                 Mailer mailer, People people, OfficeTime time, TransactionTemplate tx) {
        this.policies = policies;
        this.reminders = reminders;
        this.jdbc = jdbc;
        this.mailer = mailer;
        this.people = people;
        this.time = time;
        this.tx = tx;
    }

    // ================================================================ settings

    @Transactional(readOnly = true)
    public PolicyReminderSettings settings(CurrentUser user) {
        people.requireAdmin(user);
        return readSettings();
    }

    public PolicyReminderSettings saveSettings(CurrentUser user, PolicyReminderSettings req) {
        people.requireAdmin(user);
        TreeSet<Integer> days = new TreeSet<>();
        for (Integer d : req.daysBefore()) {
            if (d == null || d < 1 || d > 365) throw new BadRequestException("Reminder days must be between 1 and 365");
            days.add(d);
        }
        List<String> emails = Emails.parse(req.emails(), "Emails");
        tx.executeWithoutResult(s -> {
            put(KEY_DAYS, String.join(",", days.descendingSet().stream().map(String::valueOf).toList()));
            put(KEY_ON_EXPIRY, String.valueOf(req.onExpiry()));
            put(KEY_EMAILS, String.join(", ", emails));
        });
        runReminders();   // the new settings apply at once
        return readSettings();
    }

    /** Send a test email to check the mail settings. */
    public void sendTestEmail(CurrentUser user, String to) {
        people.requireAdmin(user);
        List<String> list = Emails.parse(to, "Email");
        if (list.isEmpty()) throw new BadRequestException("Write an email address");
        Mailer.Result r = mailer.send(list, "Work Desk: test email",
                "This is a test email from Work Desk.\n\nPolicy reminder emails will come from this address.");
        if (!r.sent()) throw new BadRequestException("The test email was not sent: " + r.error());
    }

    private PolicyReminderSettings readSettings() {
        List<Integer> days = new ArrayList<>();
        for (String part : get(KEY_DAYS, "30,15,8").split(",")) {
            if (!part.isBlank()) days.add(Integer.valueOf(part.trim()));
        }
        days.sort((a, b) -> b - a);
        return new PolicyReminderSettings(days, Boolean.parseBoolean(get(KEY_ON_EXPIRY, "true")),
                get(KEY_EMAILS, ""), mailer.isConfigured());
    }

    private String get(String key, String fallback) {
        List<String> v = jdbc.queryForList("select value from policy_setting where key = ?", String.class, key);
        return v.isEmpty() ? fallback : v.get(0);
    }

    private void put(String key, String value) {
        jdbc.update("insert into policy_setting (key, value) values (?, ?) on conflict (key) do update set value = excluded.value", key, value);
    }

    // ================================================================ the notices

    @Transactional(readOnly = true)
    public List<PolicyReminderResponse> list(CurrentUser user, Long policyId) {
        people.requireAdmin(user);
        List<PolicyReminder> list = policyId == null
                ? reminders.findAllByOrderByCreatedAtDescIdDesc(PageRequest.of(0, 200))
                : reminders.findByPolicyIdOrderByCreatedAtDescIdDesc(policyId);
        return list.stream().map(PolicyReminderService::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public long unreadCount(CurrentUser user) {
        people.requireAdmin(user);
        return reminders.countByReadAtIsNull();
    }

    @Transactional
    public void markAllRead(CurrentUser user) {
        people.requireAdmin(user);
        Instant now = time.now();
        reminders.findByReadAtIsNull().forEach(r -> r.setReadAt(now));
    }

    // ================================================================ the job

    /**
     * Checks every policy and sends the reminders that are due. Called by the scheduler every few minutes and
     * after policies or settings change. Safe to run often: nothing is sent twice.
     */
    public synchronized int runReminders() {
        Integer sent = tx.execute(s -> checkAll());
        return sent == null ? 0 : sent;
    }

    private int checkAll() {
        PolicyReminderSettings settings = readSettings();
        List<String> common = Emails.parse(settings.emails(), "Emails");
        LocalDate today = time.today();
        int sent = 0;
        for (Policy p : policies.findAllByOrderByIdAsc()) {
            LocalDate end = p.getEndDate();
            if (end == null || "cancelled".equalsIgnoreCase(p.getStatus())) continue;
            if (!Objects.equals(p.getRemindedEndDate(), end)) {   // new or changed end date: start again
                p.setRemindedEndDate(end);
                p.setRemindedDays(null);
                p.setExpiredNotified(false);
            }
            long left = ChronoUnit.DAYS.between(today, end);
            if (left < 0) {
                if (settings.onExpiry() && !p.isExpiredNotified()) {
                    String msg = "“" + p.getPolicyName() + "”" + number(p) + " expired on " + DAY.format(end) + ".";
                    notice(p, PolicyReminder.EXPIRED, null, msg, "Policy expired: " + p.getPolicyName(), common);
                    p.setExpiredNotified(true);
                    sent++;
                }
                continue;
            }
            // the closest reminder that applies now, if it is closer than the one already sent
            Integer closest = settings.daysBefore().stream().filter(d -> left <= d).min(Integer::compare).orElse(null);
            if (closest != null && (p.getRemindedDays() == null || closest < p.getRemindedDays())) {
                String when = left == 0 ? "today" : left == 1 ? "tomorrow" : "in " + left + " days";
                String msg = "“" + p.getPolicyName() + "”" + number(p) + " is due on " + DAY.format(end) + " (" + when + ").";
                notice(p, PolicyReminder.BEFORE, closest, msg, "Policy due " + when + ": " + p.getPolicyName(), common);
                p.setRemindedDays(closest);
                sent++;
            }
        }
        return sent;
    }

    private void notice(Policy p, String kind, Integer daysBefore, String message, String subject, List<String> common) {
        List<String> to = Emails.merge(common, Emails.parse(p.getReminderEmails(), "Reminder emails"));
        PolicyReminder r = new PolicyReminder();
        r.setPolicy(p);
        r.setKind(kind);
        r.setDaysBefore(daysBefore);
        r.setDueDate(p.getEndDate());
        r.setMessage(message.length() > 600 ? message.substring(0, 600) : message);
        r.setEmailTo(String.join(", ", to));
        r.setCreatedAt(time.now());
        if (!mailer.isConfigured()) {
            r.setEmailStatus(PolicyReminder.NOT_SET_UP);
        } else if (to.isEmpty()) {
            r.setEmailStatus(PolicyReminder.NO_RECIPIENTS);
        } else {
            Mailer.Result res = mailer.send(to, subject, emailBody(p, message));
            r.setEmailStatus(res.sent() ? PolicyReminder.SENT : PolicyReminder.FAILED);
            r.setEmailError(Texts.trimToEmpty(res.error()).length() > 500 ? res.error().substring(0, 500) : Texts.trimToEmpty(res.error()));
        }
        reminders.save(r);
    }

    private static String number(Policy p) {
        return Texts.isBlank(p.getPolicyNumber()) ? "" : " (" + p.getPolicyNumber() + ")";
    }

    private static String emailBody(Policy p, String message) {
        StringBuilder b = new StringBuilder(message).append("\n\n");
        line(b, "Policy name", p.getPolicyName());
        line(b, "Policy Id", p.getPolicyNumber());
        line(b, "Policy branch", p.getBranch());
        line(b, "Start date", p.getStartDate() == null ? "" : DAY.format(p.getStartDate()));
        line(b, "End date", p.getEndDate() == null ? "" : DAY.format(p.getEndDate()));
        line(b, "1 year amount", money(p.getAnnualAmount()));
        line(b, "People", p.getPeopleCount() == null ? "" : String.valueOf(p.getPeopleCount()));
        line(b, "Sum insured", money(p.getSumInsured()));
        line(b, "Policy holder company", p.getHolderCompany());
        line(b, "Policy holder name", p.getHolderName());
        line(b, "Status", p.getStatus());
        return b.append("\n— Work Desk (Policies)").toString();
    }

    private static void line(StringBuilder b, String label, String value) {
        if (!Texts.isBlank(value)) b.append(label).append(": ").append(value).append('\n');
    }

    private static String money(BigDecimal v) {
        return v == null ? "" : "Rs. " + v.stripTrailingZeros().toPlainString();
    }

    private static PolicyReminderResponse toResponse(PolicyReminder r) {
        List<String> to = Texts.isBlank(r.getEmailTo()) ? List.of() : List.of(r.getEmailTo().split(",\\s*"));
        return new PolicyReminderResponse(r.getId(), r.getPolicy().getId(), r.getPolicy().getPolicyName(), r.getKind(),
                r.getDaysBefore(), r.getDueDate(), r.getMessage(), r.getEmailStatus(), to, r.getEmailError(),
                r.getCreatedAt(), r.getReadAt() != null);
    }
}
