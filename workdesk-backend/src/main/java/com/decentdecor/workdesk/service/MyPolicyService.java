package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.policy.DocumentResponse;
import com.decentdecor.workdesk.dto.policy.MyPolicyResponse;
import com.decentdecor.workdesk.entity.Employee;
import com.decentdecor.workdesk.entity.Policy;
import com.decentdecor.workdesk.entity.PolicyMember;
import com.decentdecor.workdesk.exception.NotFoundException;
import com.decentdecor.workdesk.repository.PolicyClaimFileRepository;
import com.decentdecor.workdesk.repository.PolicyMemberRepository;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.support.People;
import com.decentdecor.workdesk.util.OfficeTime;
import com.decentdecor.workdesk.util.Texts;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "My policies" for anyone signed in: the policies they are covered by. A policy is theirs when one of its members
 * has their name AND their employee code (in the policy's "Employee code" / "Emp code" / "Employee ID" column).
 * Only policies still in force (not cancelled, not past their end date). They see the name, dates, eligibility,
 * benefits, when to use it and how to claim; not the amounts or the other members.
 */
@Service
public class MyPolicyService {
    /** Member column headings that hold the employee code. */
    static final Pattern CODE_COLUMN = Pattern.compile("^(emp(loyee)?\\.?\\s*(code|id|no\\.?|number))$", Pattern.CASE_INSENSITIVE);

    private final PolicyMemberRepository members;
    private final PolicyClaimFileRepository claimFiles;
    private final People people;
    private final OfficeTime time;

    public MyPolicyService(PolicyMemberRepository members, PolicyClaimFileRepository claimFiles, People people, OfficeTime time) {
        this.members = members;
        this.claimFiles = claimFiles;
        this.people = people;
        this.time = time;
    }

    @Transactional(readOnly = true)
    public List<MyPolicyResponse> list(CurrentUser user) {
        return mine(people.me(user)).stream()
                .sorted(Comparator.comparing(Policy::getEndDate, Comparator.nullsLast(Comparator.naturalOrder())).thenComparing(Policy::getId))
                .map(MyPolicyService::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public MyPolicyResponse get(CurrentUser user, Long policyId) {
        return toResponse(mine(user, policyId));
    }

    /** One of the policy's "How to claim" PDFs, to open or share. */
    @Transactional(readOnly = true)
    public DocumentResponse claimFile(CurrentUser user, Long policyId, Long fileId) {
        Policy p = mine(user, policyId);
        return PolicyClaimService.document(claimFiles.findByIdAndPolicyId(fileId, p.getId())
                .orElseThrow(() -> NotFoundException.of("Claim document")));
    }

    private Policy mine(CurrentUser user, Long policyId) {
        return mine(people.me(user)).stream().filter(p -> p.getId().equals(policyId)).findFirst()
                .orElseThrow(() -> NotFoundException.of("Policy"));
    }

    /** The policies in force that list this employee (name + employee code). */
    List<Policy> mine(Employee me) {
        String code = norm(me.getEmployeeCode());
        if (code.isEmpty() || Texts.isBlank(me.getFullName())) return List.of();
        LocalDate today = time.today();
        Map<Long, Policy> found = new LinkedHashMap<>();
        for (PolicyMember m : members.findByNameIgnoreCase(me.getFullName().trim())) {
            Policy p = m.getPolicy();
            if (!inForce(p, today)) continue;
            boolean codeMatches = m.getFields().entrySet().stream()
                    .anyMatch(e -> CODE_COLUMN.matcher(e.getKey().trim()).matches() && norm(e.getValue()).equals(code));
            if (codeMatches) found.putIfAbsent(p.getId(), p);
        }
        return List.copyOf(found.values());
    }

    private static boolean inForce(Policy p, LocalDate today) {
        String s = Texts.trimToEmpty(p.getStatus()).toLowerCase();
        if (s.equals("cancelled") || s.equals("expired")) return false;
        return p.getEndDate() == null || !p.getEndDate().isBefore(today);
    }

    /** "emp 007 " and "EMP007" match. */
    private static String norm(String s) {
        return s == null ? "" : s.replaceAll("\\s+", "").toLowerCase();
    }

    private static List<String> lines(String text) {
        return Texts.isBlank(text) ? List.of() : Arrays.stream(text.split("\\r?\\n")).map(String::trim).filter(l -> !l.isEmpty()).toList();
    }

    private static MyPolicyResponse toResponse(Policy p) {
        return new MyPolicyResponse(p.getId(), p.getPolicyName(), p.getPolicyNumber(), p.getStartDate(), p.getEndDate(),
                p.getEligibilityNote(), lines(p.getBenefits()), lines(p.getWhenToUse()),
                List.copyOf(p.getClaimSteps()), List.copyOf(p.getClaimDocuments()), List.copyOf(p.getClaimFiles()));
    }
}
