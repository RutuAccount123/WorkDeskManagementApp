package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.policy.PolicyImportRequest;
import com.decentdecor.workdesk.dto.policy.PolicyRequest;
import com.decentdecor.workdesk.dto.policy.PolicyResponse;
import com.decentdecor.workdesk.entity.Policy;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.exception.NotFoundException;
import com.decentdecor.workdesk.repository.PolicyRepository;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.support.Emails;
import com.decentdecor.workdesk.service.support.People;
import com.decentdecor.workdesk.util.OfficeTime;
import com.decentdecor.workdesk.util.Texts;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Policies tab: the company's insurance policies. Main admins only (not department admins). Stands on its own. */
@Service
public class PolicyService {
    private final PolicyRepository policies;
    private final People people;
    private final OfficeTime time;

    public PolicyService(PolicyRepository policies, People people, OfficeTime time) {
        this.policies = policies;
        this.people = people;
        this.time = time;
    }

    @Transactional(readOnly = true)
    public List<PolicyResponse> list(CurrentUser user) {
        people.requireAdmin(user);
        return policies.findAllByOrderByIdAsc().stream().map(PolicyService::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public PolicyResponse get(CurrentUser user, Long id) {
        people.requireAdmin(user);
        return toResponse(find(id));
    }

    @Transactional
    public PolicyResponse create(CurrentUser user, PolicyRequest req) {
        people.requireAdmin(user);
        Policy p = new Policy();
        p.setCreatedAt(time.now());
        apply(p, req, "");
        return toResponse(policies.save(p));
    }

    /** POST /api/policies/import: rows pasted from Excel. One bad row adds none of them. */
    @Transactional
    public List<PolicyResponse> importAll(CurrentUser user, PolicyImportRequest req) {
        people.requireAdmin(user);
        Instant now = time.now();
        List<Policy> added = new ArrayList<>();
        for (int i = 0; i < req.policies().size(); i++) {
            Policy p = new Policy();
            p.setCreatedAt(now);
            apply(p, req.policies().get(i), "Row " + (i + 1) + ": ");
            added.add(p);
        }
        return policies.saveAll(added).stream().map(PolicyService::toResponse).toList();
    }

    @Transactional
    public PolicyResponse update(CurrentUser user, Long id, PolicyRequest req) {
        people.requireAdmin(user);
        Policy p = find(id);
        apply(p, req, "");
        return toResponse(p);
    }

    @Transactional
    public void delete(CurrentUser user, Long id) {
        people.requireAdmin(user);
        policies.delete(find(id));
    }

    private Policy find(Long id) {
        return policies.findById(id).orElseThrow(() -> NotFoundException.of("Policy"));
    }

    private void apply(Policy p, PolicyRequest req, String where) {
        if (Texts.isBlank(req.policyName())) throw new BadRequestException(where + "Write the policy name");
        LocalDate start = date(req.startDate(), "start date", where);
        LocalDate end = date(req.endDate(), "end date", where);
        if (start != null && end != null && end.isBefore(start)) {
            throw new BadRequestException(where + "The end date must be on or after the start date");
        }
        p.setPolicyName(req.policyName().trim());
        p.setPolicyNumber(Texts.trimToEmpty(req.policyNumber()));
        p.setBranch(Texts.trimToEmpty(req.branch()));
        p.setStartDate(start);
        p.setEndDate(end);
        p.setAnnualAmount(req.annualAmount());
        p.setPeopleCount(req.peopleCount());
        p.setSumInsured(req.sumInsured());
        p.setHolderCompany(Texts.trimToEmpty(req.holderCompany()));
        p.setHolderName(Texts.trimToEmpty(req.holderName()));
        p.setStatus(Texts.trimToEmpty(req.status()));
        if (req.eligibilityNote() != null) p.setEligibilityNote(req.eligibilityNote().trim());
        if (req.benefits() != null) p.setBenefits(req.benefits().trim());
        if (req.whenToUse() != null) p.setWhenToUse(req.whenToUse().trim());
        p.setReminderEmails(String.join(", ", Emails.parse(req.reminderEmails(), where + "Reminder emails")));
        p.setUpdatedAt(time.now());
    }

    private static LocalDate date(String value, String label, String where) {
        try {
            return OfficeTime.parseDate(value, label);
        } catch (BadRequestException e) {
            throw new BadRequestException(where + e.getMessage());
        }
    }

    static PolicyResponse toResponse(Policy p) {
        return new PolicyResponse(p.getId(), p.getPolicyName(), p.getPolicyNumber(), p.getBranch(),
                p.getStartDate(), p.getEndDate(), p.getAnnualAmount(), p.getPeopleCount(), p.getSumInsured(),
                p.getHolderCompany(), p.getHolderName(), p.getStatus(), Emails.parse(p.getReminderEmails(), "Reminder emails"),
                List.copyOf(p.getCriteria()), p.getJoinToken(), List.copyOf(p.getClaimSteps()), List.copyOf(p.getClaimDocuments()),
                List.copyOf(p.getClaimFiles()), List.copyOf(p.getMemberColumns()), p.getEligibilityNote(), p.getBenefits(), p.getWhenToUse(),
                p.getCreatedAt(), p.getUpdatedAt());
    }
}
