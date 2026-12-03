package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.policy.InviteAnswer;
import com.decentdecor.workdesk.dto.policy.InviteRequest;
import com.decentdecor.workdesk.dto.policy.InviteResponse;
import com.decentdecor.workdesk.entity.Employee;
import com.decentdecor.workdesk.entity.Policy;
import com.decentdecor.workdesk.entity.PolicyInvite;
import com.decentdecor.workdesk.entity.PolicyJoinRequest;
import com.decentdecor.workdesk.entity.enums.NotificationType;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.exception.NotFoundException;
import com.decentdecor.workdesk.repository.EmployeeRepository;
import com.decentdecor.workdesk.repository.PolicyInviteRepository;
import com.decentdecor.workdesk.repository.PolicyJoinRequestRepository;
import com.decentdecor.workdesk.repository.PolicyRepository;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.support.People;
import com.decentdecor.workdesk.util.OfficeTime;
import com.decentdecor.workdesk.util.Texts;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A policy's eligibility checklist sent to employees inside Work Desk (instead of the link).
 * Admin: send to chosen employees with a reply-by date, see who answered, take one back.
 * Employee: sees it under My policies -> Requests (and a notification), confirms the points, uploads the PDFs
 * and sends it; it then waits in the policy's Requests tab like a link request.
 */
@Service
public class PolicyInviteService {
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    private final PolicyRepository policies;
    private final PolicyInviteRepository invites;
    private final PolicyJoinRequestRepository requests;
    private final EmployeeRepository employees;
    private final PublicPolicyService checks;
    private final NotificationService notifications;
    private final People people;
    private final OfficeTime time;

    public PolicyInviteService(PolicyRepository policies, PolicyInviteRepository invites, PolicyJoinRequestRepository requests,
                               EmployeeRepository employees, PublicPolicyService checks, NotificationService notifications,
                               People people, OfficeTime time) {
        this.policies = policies;
        this.invites = invites;
        this.requests = requests;
        this.employees = employees;
        this.checks = checks;
        this.notifications = notifications;
        this.people = people;
        this.time = time;
    }

    // ================================================================ admin

    /** Sends to each chosen employee who has no open request for this policy yet. Returns the new ones. */
    @Transactional
    public List<InviteResponse> send(CurrentUser user, Long policyId, InviteRequest req) {
        Employee me = people.requireAdmin(user);
        Policy p = policy(policyId);
        LocalDate due = OfficeTime.parseDate(req.dueDate(), "reply-by date");
        if (due != null && due.isBefore(time.today())) throw new BadRequestException("The reply-by date cannot be in the past");
        Instant now = time.now();
        List<InviteResponse> sent = new ArrayList<>();
        for (Long employeeId : new LinkedHashSet<>(req.employeeIds())) {
            Employee e = employees.findById(employeeId).filter(Employee::isActive)
                    .orElseThrow(() -> new BadRequestException("Choose active employees only"));
            if (invites.existsByPolicyIdAndEmployeeIdAndStatus(policyId, employeeId, PolicyInvite.PENDING)) continue;
            PolicyInvite i = new PolicyInvite();
            i.setPolicy(p);
            i.setEmployee(e);
            i.setDueDate(due);
            i.setSentBy(me);
            i.setSentAt(now);
            invites.save(i);
            notifications.send(e, null, NotificationType.POLICY_REQUEST, "Policy: please fill the eligibility for “"
                    + p.getPolicyName() + "”" + (due == null ? "" : " by " + DAY.format(due)) + " (My policies → Requests)");
            sent.add(toResponse(i, false));
        }
        return sent;
    }

    @Transactional(readOnly = true)
    public List<InviteResponse> listForPolicy(CurrentUser user, Long policyId) {
        people.requireAdmin(user);
        policy(policyId);
        return invites.findByPolicyIdOrderBySentAtDescIdDesc(policyId).stream().map(i -> toResponse(i, false)).toList();
    }

    @Transactional
    public InviteResponse cancel(CurrentUser user, Long policyId, Long inviteId) {
        people.requireAdmin(user);
        PolicyInvite i = invites.findByIdAndPolicyId(inviteId, policyId).orElseThrow(() -> NotFoundException.of("Request"));
        if (!PolicyInvite.PENDING.equals(i.getStatus())) throw new BadRequestException("Only a request still waiting can be taken back");
        i.setStatus(PolicyInvite.CANCELLED);
        return toResponse(i, false);
    }

    // ================================================================ employee

    /** My policies -> Requests: what was sent to me (waiting ones first). */
    @Transactional(readOnly = true)
    public List<InviteResponse> mine(CurrentUser user) {
        Employee me = people.me(user);
        return invites.findByEmployeeIdOrderBySentAtDescIdDesc(me.getId()).stream()
                .filter(i -> !PolicyInvite.CANCELLED.equals(i.getStatus()))
                .sorted((a, b) -> Boolean.compare(!PolicyInvite.PENDING.equals(a.getStatus()), !PolicyInvite.PENDING.equals(b.getStatus())))
                .map(i -> toResponse(i, true)).toList();
    }

    /** My answer: the points confirmed and the PDFs. It goes to the policy's Requests tab for an admin. */
    @Transactional
    public InviteResponse answer(CurrentUser user, Long inviteId, InviteAnswer answer) {
        Employee me = people.me(user);
        PolicyInvite i = invites.findByIdAndEmployeeId(inviteId, me.getId()).orElseThrow(() -> NotFoundException.of("Request"));
        if (!PolicyInvite.PENDING.equals(i.getStatus())) {
            throw new BadRequestException(PolicyInvite.SUBMITTED.equals(i.getStatus()) ? "You already sent this" : "This request was taken back");
        }
        String phone = Texts.isBlank(answer.phone()) ? me.getPhone() : answer.phone();
        PolicyJoinRequest r = checks.build(i.getPolicy(), me.getFullName(), phone, answer.confirmed(), answer.documents());
        r.setEmployee(me);
        requests.save(r);
        i.setStatus(PolicyInvite.SUBMITTED);
        i.setRequest(r);
        notifications.send(i.getSentBy(), null, NotificationType.POLICY_REQUEST,
                me.getFullName() + " sent the eligibility for “" + i.getPolicy().getPolicyName() + "”: check it in the policy's Requests tab");
        return toResponse(i, true);
    }

    private Policy policy(Long id) {
        return policies.findById(id).orElseThrow(() -> NotFoundException.of("Policy"));
    }

    private InviteResponse toResponse(PolicyInvite i, boolean withCriteria) {
        Employee e = i.getEmployee();
        boolean overdue = PolicyInvite.PENDING.equals(i.getStatus()) && i.getDueDate() != null && i.getDueDate().isBefore(time.today());
        return new InviteResponse(i.getId(), i.getPolicy().getId(), i.getPolicy().getPolicyName(), e.getId(), e.getFullName(),
                e.getEmployeeCode(), i.getDueDate(), overdue, i.getStatus(), i.getSentBy().getFullName(), i.getSentAt(),
                i.getRequest() == null ? null : i.getRequest().getId(),
                withCriteria ? List.copyOf(i.getPolicy().getCriteria()) : List.of());
    }
}
