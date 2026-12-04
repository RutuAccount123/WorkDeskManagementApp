package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.policy.PublicJoinRequest;
import com.decentdecor.workdesk.dto.policy.PublicPolicyResponse;
import com.decentdecor.workdesk.entity.Policy;
import com.decentdecor.workdesk.entity.PolicyJoinDocument;
import com.decentdecor.workdesk.entity.PolicyJoinRequest;
import com.decentdecor.workdesk.entity.json.PolicyCriterion;
import com.decentdecor.workdesk.entity.json.RequestCriterion;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.exception.NotFoundException;
import com.decentdecor.workdesk.exception.TooManyRequestsException;
import com.decentdecor.workdesk.repository.PolicyJoinRequestRepository;
import com.decentdecor.workdesk.repository.PolicyRepository;
import com.decentdecor.workdesk.util.OfficeTime;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Deque;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The policy share link (/p/{token}), open to anyone with the link (no sign-in): it shows only the policy's
 * name and eligibility checklist. The person confirms every point, sends the PDFs asked for, and their request
 * waits for an admin. Only PDF files; limits on size and on how often one address can send.
 */
@Service
public class PublicPolicyService {
    static final int MAX_FILE_BYTES = 5 * 1024 * 1024;
    static final int MAX_TOTAL_BYTES = 20 * 1024 * 1024;
    private static final int MAX_REQUESTS = 10;
    private static final Duration WINDOW = Duration.ofHours(1);
    private static final Pattern PHONE = Pattern.compile("^[+0-9 ()-]{6,30}$");

    private final PolicyRepository policies;
    private final PolicyJoinRequestRepository requests;
    private final OfficeTime time;
    private final Map<String, Deque<Instant>> recent = new ConcurrentHashMap<>();

    public PublicPolicyService(PolicyRepository policies, PolicyJoinRequestRepository requests, OfficeTime time) {
        this.policies = policies;
        this.requests = requests;
        this.time = time;
    }

    @Transactional(readOnly = true)
    public PublicPolicyResponse get(String token) {
        Policy p = open(token);
        return new PublicPolicyResponse(p.getPolicyName(), List.copyOf(p.getCriteria()));
    }

    @Transactional
    public void submit(String token, PublicJoinRequest req, String address) {
        Policy p = open(token);
        PolicyJoinRequest r = build(p, req.fullName(), req.phone(), req.confirmed(), req.documents());
        allow(p.getJoinToken(), address);
        requests.save(r);
    }

    /**
     * A join request with every rule checked: every point confirmed, a valid phone, only PDFs (5 MB each,
     * 20 MB together), and a PDF for every point that needs one. Not saved yet. Used for the link and inside Work Desk.
     */
    PolicyJoinRequest build(Policy p, String fullName, String phoneText, List<Boolean> confirmedAnswers,
                            List<PublicJoinRequest.Upload> documents) {
        List<PolicyCriterion> criteria = p.getCriteria();
        List<Boolean> confirmed = confirmedAnswers == null ? List.of() : confirmedAnswers;
        if (confirmed.size() != criteria.size() || confirmed.stream().anyMatch(c -> !Boolean.TRUE.equals(c))) {
            throw new BadRequestException("Please confirm every point to apply");
        }
        if (fullName == null || fullName.isBlank()) throw new BadRequestException("Write your full name");
        String phone = phoneText == null ? "" : phoneText.trim();
        if (!PHONE.matcher(phone).matches()) throw new BadRequestException("Write a valid phone number");

        List<PublicJoinRequest.Upload> uploads = documents == null ? List.of() : documents;
        Set<Integer> withFile = new HashSet<>();
        List<PolicyJoinDocument> docs = new ArrayList<>();
        long total = 0;
        Instant now = time.now();
        for (PublicJoinRequest.Upload u : uploads) {
            if (u.criterionIndex() < 0 || u.criterionIndex() >= criteria.size()) throw new BadRequestException("A file is for a point that does not exist");
            byte[] bytes = pdf(u.fileName(), u.data());
            total += bytes.length;
            if (total > MAX_TOTAL_BYTES) throw new BadRequestException("All files together must be 20 MB or smaller");
            PolicyJoinDocument d = new PolicyJoinDocument();
            d.setCriterionIndex(u.criterionIndex());
            d.setFileName(u.fileName().trim());
            d.setContentType("application/pdf");
            d.setSizeBytes(bytes.length);
            d.setData(bytes);
            d.setCreatedAt(now);
            docs.add(d);
            withFile.add(u.criterionIndex());
        }
        for (int i = 0; i < criteria.size(); i++) {
            if (criteria.get(i).needsDocument() && !withFile.contains(i)) {
                throw new BadRequestException("Attach the PDF for: " + criteria.get(i).text());
            }
        }
        PolicyJoinRequest r = new PolicyJoinRequest();
        r.setPolicy(p);
        r.setFullName(fullName.trim());
        r.setPhone(phone);
        r.setCriteria(criteria.stream().map(c -> new RequestCriterion(c.text(), c.needsDocument(), true)).toList());
        r.setSubmittedAt(now);
        for (PolicyJoinDocument d : docs) {
            d.setRequest(r);
            r.getDocuments().add(d);
        }
        return r;
    }

    /** The bytes of a PDF sent as Base64 (5 MB at most); anything that is not a PDF is refused. */
    static byte[] pdf(String fileName, String data) {
        return pdf(fileName, data, MAX_FILE_BYTES);
    }

    /** The same with another size limit (bytes). */
    static byte[] pdf(String fileName, String data, int maxBytes) {
        String name = fileName == null ? "file" : fileName.trim();
        if (data.length() > maxBytes * 4L / 3L + 8) throw tooBig(name, maxBytes);
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(data.trim());
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Could not read \"" + name + "\"");
        }
        if (bytes.length == 0) throw new BadRequestException("\"" + name + "\" is empty");
        if (bytes.length > maxBytes) throw tooBig(name, maxBytes);
        if (bytes.length < 5 || bytes[0] != '%' || bytes[1] != 'P' || bytes[2] != 'D' || bytes[3] != 'F' || bytes[4] != '-') {
            throw new BadRequestException("\"" + name + "\" is not a PDF. Only PDF files can be sent");
        }
        return bytes;
    }

    private static BadRequestException tooBig(String name, int maxBytes) {
        return new BadRequestException("\"" + name + "\" is bigger than " + maxBytes / (1024 * 1024) + " MB");
    }

    private Policy open(String token) {
        if (token == null || token.isBlank() || token.length() > 64) throw NotFoundException.of("Link");
        return policies.findByJoinToken(token.trim()).orElseThrow(() -> NotFoundException.of("Link"));
    }

    private void allow(String token, String address) {
        Instant now = time.now();
        Deque<Instant> q = recent.computeIfAbsent(token + "|" + (address == null ? "?" : address), k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && q.peekFirst().isBefore(now.minus(WINDOW))) q.removeFirst();
            if (q.size() >= MAX_REQUESTS) throw new TooManyRequestsException("Too many requests sent. Please try again later.");
            q.addLast(now);
        }
    }
}
