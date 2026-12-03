package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.policy.CriteriaRequest;
import com.decentdecor.workdesk.dto.policy.MemberColumnsRequest;
import com.decentdecor.workdesk.dto.policy.DocumentResponse;
import com.decentdecor.workdesk.dto.policy.JoinRequestResponse;
import com.decentdecor.workdesk.dto.policy.MemberImportRequest;
import com.decentdecor.workdesk.dto.policy.MemberRequest;
import com.decentdecor.workdesk.dto.policy.MemberResponse;
import com.decentdecor.workdesk.dto.policy.PolicyResponse;
import com.decentdecor.workdesk.entity.Employee;
import com.decentdecor.workdesk.entity.Policy;
import com.decentdecor.workdesk.entity.PolicyJoinDocument;
import com.decentdecor.workdesk.entity.PolicyJoinRequest;
import com.decentdecor.workdesk.entity.PolicyMember;
import com.decentdecor.workdesk.entity.enums.NotificationType;
import com.decentdecor.workdesk.entity.json.PolicyCriterion;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.exception.NotFoundException;
import com.decentdecor.workdesk.repository.PolicyJoinDocumentRepository;
import com.decentdecor.workdesk.repository.PolicyJoinRequestRepository;
import com.decentdecor.workdesk.repository.PolicyMemberRepository;
import com.decentdecor.workdesk.repository.PolicyRepository;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.support.People;
import com.decentdecor.workdesk.util.OfficeTime;
import com.decentdecor.workdesk.util.Texts;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Policy members, the admin side: the eligibility checklist, the share link, the requests people send through it
 * (accept = add as member, or reject), and the member list: its columns (chosen per policy), add / edit by hand,
 * import from Excel, remove. Main admins only.
 */
@Service
public class PolicyMemberService {
    private static final String PHONE = "Phone";
    private static final String EMPLOYEE_CODE = "Employee code";
    private static final int MAX_COLUMN_NAME = 60;
    private static final int MAX_VALUE = 500;

    private final PolicyRepository policies;
    private final PolicyJoinRequestRepository requests;
    private final PolicyJoinDocumentRepository documents;
    private final PolicyMemberRepository members;
    private final People people;
    private final OfficeTime time;
    private final NotificationService notifications;

    public PolicyMemberService(PolicyRepository policies, PolicyJoinRequestRepository requests,
                               PolicyJoinDocumentRepository documents, PolicyMemberRepository members,
                               People people, OfficeTime time, NotificationService notifications) {
        this.notifications = notifications;
        this.policies = policies;
        this.requests = requests;
        this.documents = documents;
        this.members = members;
        this.people = people;
        this.time = time;
    }

    // ================================================================ checklist and share link

    @Transactional
    public PolicyResponse saveCriteria(CurrentUser user, Long policyId, CriteriaRequest req) {
        people.requireAdmin(user);
        Policy p = policy(policyId);
        List<PolicyCriterion> list = new ArrayList<>();
        for (PolicyCriterion c : req.criteria()) {
            String text = Texts.trimToEmpty(c.text());
            if (text.isEmpty()) continue;   // empty rows are dropped
            if (text.length() > 300) throw new BadRequestException("Each point must be 300 characters or fewer");
            list.add(new PolicyCriterion(text, c.needsDocument()));
        }
        p.setCriteria(list);
        p.setUpdatedAt(time.now());
        return PolicyService.toResponse(p);
    }

    /** Turns the share link on (or gives it a new address: the old link stops working). */
    @Transactional
    public PolicyResponse newShareLink(CurrentUser user, Long policyId) {
        people.requireAdmin(user);
        Policy p = policy(policyId);
        p.setJoinToken(PublicFormService.newToken());
        p.setUpdatedAt(time.now());
        return PolicyService.toResponse(p);
    }

    @Transactional
    public PolicyResponse stopSharing(CurrentUser user, Long policyId) {
        people.requireAdmin(user);
        Policy p = policy(policyId);
        p.setJoinToken(null);
        p.setUpdatedAt(time.now());
        return PolicyService.toResponse(p);
    }

    // ================================================================ requests

    @Transactional(readOnly = true)
    public List<JoinRequestResponse> requests(CurrentUser user, Long policyId) {
        people.requireAdmin(user);
        policy(policyId);
        return requests.findByPolicyIdOrderBySubmittedAtDescIdDesc(policyId).stream().map(PolicyMemberService::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public DocumentResponse document(CurrentUser user, Long policyId, Long requestId, Long documentId) {
        people.requireAdmin(user);
        PolicyJoinDocument d = documents.findByIdAndRequestIdAndRequestPolicyId(documentId, requestId, policyId)
                .orElseThrow(() -> NotFoundException.of("Document"));
        return new DocumentResponse(d.getId(), d.getFileName(), d.getContentType(), Base64.getEncoder().encodeToString(d.getData()));
    }

    /** Accept: the person becomes a member of the policy. */
    @Transactional
    public MemberResponse accept(CurrentUser user, Long policyId, Long requestId) {
        Employee me = people.requireAdmin(user);
        PolicyJoinRequest r = pendingRequest(policyId, requestId);
        Instant now = time.now();
        r.setStatus(PolicyJoinRequest.ACCEPTED);
        r.setDecidedAt(now);
        r.setDecidedBy(me);
        PolicyMember m = new PolicyMember();
        m.setPolicy(r.getPolicy());
        m.setFullName(r.getFullName());
        Policy p = r.getPolicy();
        put(p, m, PHONE, r.getPhone());   // keep the phone they gave
        Employee e = r.getEmployee();
        if (e != null) {
            // sent from inside Work Desk: their employee code goes on the list, so the policy shows in their My policies
            String codeColumn = p.getMemberColumns().stream().filter(c -> MyPolicyService.CODE_COLUMN.matcher(c.trim()).matches())
                    .findFirst().orElse(EMPLOYEE_CODE);
            put(p, m, codeColumn, e.getEmployeeCode());
            m.setFullName(e.getFullName());
            notifications.send(e, null, NotificationType.POLICY_REQUEST,
                    "You were added to the policy \u201c" + p.getPolicyName() + "\u201d (see My policies)");
        }
        m.setJoinRequest(r);
        m.setAddedBy(me);
        m.setAddedAt(now);
        return toResponse(members.save(m));
    }

    /** Puts a value in a member column, adding the column at the front if the policy does not have it. */
    private static void put(Policy p, PolicyMember m, String column, String value) {
        if (Texts.isBlank(value)) return;
        String col = p.getMemberColumns().stream().filter(c -> c.equalsIgnoreCase(column)).findFirst().orElse(null);
        if (col == null) {
            List<String> cols = new ArrayList<>(p.getMemberColumns());
            cols.add(0, column);
            p.setMemberColumns(cols);
            col = column;
        }
        m.getFields().put(col, value.trim());
    }

    @Transactional
    public JoinRequestResponse reject(CurrentUser user, Long policyId, Long requestId, String reason) {
        Employee me = people.requireAdmin(user);
        PolicyJoinRequest r = pendingRequest(policyId, requestId);
        r.setStatus(PolicyJoinRequest.REJECTED);
        r.setRejectReason(Texts.trimToEmpty(reason));
        r.setDecidedAt(time.now());
        r.setDecidedBy(me);
        if (r.getEmployee() != null) {
            notifications.send(r.getEmployee(), null, NotificationType.POLICY_REQUEST,
                    "Your request for the policy \u201c" + r.getPolicy().getPolicyName() + "\u201d was not accepted"
                            + (Texts.isBlank(reason) ? "" : ": " + reason.trim()));
        }
        return toResponse(r);
    }

    private PolicyJoinRequest pendingRequest(Long policyId, Long requestId) {
        PolicyJoinRequest r = requests.findById(requestId)
                .filter(x -> x.getPolicy().getId().equals(policyId))
                .orElseThrow(() -> NotFoundException.of("Request"));
        if (!PolicyJoinRequest.PENDING.equals(r.getStatus())) {
            throw new BadRequestException("This request was already " + r.getStatus().toLowerCase());
        }
        return r;
    }

    // ================================================================ members

    @Transactional(readOnly = true)
    public List<MemberResponse> members(CurrentUser user, Long policyId) {
        people.requireAdmin(user);
        policy(policyId);
        return members.findByPolicyIdOrderByFullNameAscIdAsc(policyId).stream().map(PolicyMemberService::toResponse).toList();
    }

    /** The member list's columns: add, rename (values move with it), reorder, delete. */
    @Transactional
    public PolicyResponse saveColumns(CurrentUser user, Long policyId, MemberColumnsRequest req) {
        people.requireAdmin(user);
        Policy p = policy(policyId);
        List<String> names = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        Map<String, String> renames = new LinkedHashMap<>();
        for (MemberColumnsRequest.Column c : req.columns()) {
            String name = Texts.trimToEmpty(c.name()).replaceAll("\\s+", " ");
            if (name.isEmpty()) throw new BadRequestException("Give every column a name");
            if (name.length() > MAX_COLUMN_NAME) throw new BadRequestException("Column names must be " + MAX_COLUMN_NAME + " characters or fewer");
            if (name.equalsIgnoreCase("Name") || name.equalsIgnoreCase("Full name")) throw new BadRequestException("Name is always a column; choose another name");
            if (!seen.add(name.toLowerCase())) throw new BadRequestException("Two columns are called \"" + name + "\"");
            names.add(name);
            String was = Texts.trimToEmpty(c.was());
            if (!was.isEmpty() && !was.equals(name)) renames.put(was, name);
        }
        if (!renames.isEmpty()) {
            for (PolicyMember m : members.findByPolicyIdOrderByFullNameAscIdAsc(policyId)) {
                Map<String, String> f = new LinkedHashMap<>(m.getFields());
                Map<String, String> moved = new LinkedHashMap<>();
                renames.forEach((from, to) -> { if (f.containsKey(from)) moved.put(to, f.remove(from)); });
                f.putAll(moved);
                m.setFields(f);
            }
        }
        p.setMemberColumns(names);
        p.setUpdatedAt(time.now());
        return PolicyService.toResponse(p);
    }

    @Transactional
    public MemberResponse addMember(CurrentUser user, Long policyId, MemberRequest req) {
        Employee me = people.requireAdmin(user);
        return toResponse(members.save(member(policy(policyId), req, me, time.now(), "")));
    }

    @Transactional
    public MemberResponse updateMember(CurrentUser user, Long policyId, Long memberId, MemberRequest req) {
        people.requireAdmin(user);
        PolicyMember m = members.findByIdAndPolicyId(memberId, policyId).orElseThrow(() -> NotFoundException.of("Member"));
        PolicyMember changed = member(m.getPolicy(), req, null, null, "");
        m.setFullName(changed.getFullName());
        Map<String, String> f = new LinkedHashMap<>(m.getFields());   // values of deleted columns stay
        m.getPolicy().getMemberColumns().forEach(f::remove);
        f.putAll(changed.getFields());
        m.setFields(f);
        return toResponse(m);
    }

    /** Rows pasted from Excel. One bad row adds none of them. */
    @Transactional
    public List<MemberResponse> importMembers(CurrentUser user, Long policyId, MemberImportRequest req) {
        Employee me = people.requireAdmin(user);
        Policy p = policy(policyId);
        Instant now = time.now();
        List<PolicyMember> added = new ArrayList<>();
        for (int i = 0; i < req.members().size(); i++) {
            added.add(member(p, req.members().get(i), me, now, "Row " + (i + 1) + ": "));
        }
        return members.saveAll(added).stream().map(PolicyMemberService::toResponse).toList();
    }

    @Transactional
    public void removeMember(CurrentUser user, Long policyId, Long memberId) {
        people.requireAdmin(user);
        members.delete(members.findByIdAndPolicyId(memberId, policyId).orElseThrow(() -> NotFoundException.of("Member")));
    }

    private static PolicyMember member(Policy p, MemberRequest req, Employee me, Instant now, String where) {
        if (Texts.isBlank(req.fullName())) throw new BadRequestException(where + "Write the member's name");
        Map<String, String> fields = new LinkedHashMap<>();
        if (req.fields() != null) {
            for (Map.Entry<String, String> e : req.fields().entrySet()) {
                String col = p.getMemberColumns().stream().filter(c -> c.equalsIgnoreCase(Texts.trimToEmpty(e.getKey()))).findFirst()
                        .orElseThrow(() -> new BadRequestException(where + "This policy has no column \"" + e.getKey() + "\""));
                String value = Texts.trimToEmpty(e.getValue());
                if (value.length() > MAX_VALUE) throw new BadRequestException(where + col + ": must be " + MAX_VALUE + " characters or fewer");
                if (!value.isEmpty()) fields.put(col, value);
            }
        }
        PolicyMember m = new PolicyMember();
        m.setPolicy(p);
        m.setFullName(req.fullName().trim());
        m.setFields(fields);
        m.setAddedBy(me);
        m.setAddedAt(now);
        return m;
    }

    private Policy policy(Long id) {
        return policies.findById(id).orElseThrow(() -> NotFoundException.of("Policy"));
    }

    // ================================================================ answers

    static JoinRequestResponse toResponse(PolicyJoinRequest r) {
        return new JoinRequestResponse(r.getId(), r.getPolicy().getId(), r.getFullName(), r.getPhone(), List.copyOf(r.getCriteria()),
                r.getDocuments().stream().map(d -> new JoinRequestResponse.DocumentInfo(d.getId(), d.getCriterionIndex(),
                        d.getFileName(), d.getContentType(), d.getSizeBytes())).toList(),
                r.getStatus(), r.getRejectReason(), r.getSubmittedAt(), r.getDecidedAt(),
                r.getDecidedBy() == null ? null : r.getDecidedBy().getFullName(),
                r.getEmployee() == null ? null : r.getEmployee().getFullName()
                        + (Texts.isBlank(r.getEmployee().getEmployeeCode()) ? "" : " (" + r.getEmployee().getEmployeeCode() + ")"));
    }

    private static MemberResponse toResponse(PolicyMember m) {
        return new MemberResponse(m.getId(), m.getFullName(), Map.copyOf(m.getFields()),
                m.getJoinRequest() == null ? null : m.getJoinRequest().getId(),
                m.getAddedBy() == null ? null : m.getAddedBy().getFullName(), m.getAddedAt());
    }
}
