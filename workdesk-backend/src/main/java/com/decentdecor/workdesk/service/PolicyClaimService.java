package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.policy.ClaimGuideRequest;
import com.decentdecor.workdesk.dto.policy.DocumentResponse;
import com.decentdecor.workdesk.dto.policy.PdfUpload;
import com.decentdecor.workdesk.dto.policy.PolicyResponse;
import com.decentdecor.workdesk.entity.Policy;
import com.decentdecor.workdesk.entity.PolicyClaimFile;
import com.decentdecor.workdesk.entity.json.ClaimFile;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.exception.NotFoundException;
import com.decentdecor.workdesk.repository.PolicyClaimFileRepository;
import com.decentdecor.workdesk.repository.PolicyRepository;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.support.People;
import com.decentdecor.workdesk.util.OfficeTime;
import com.decentdecor.workdesk.util.Texts;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** "How to claim" for a policy: steps, documents needed, and the PDF documents (claim form, guide...). Main admins only. */
@Service
public class PolicyClaimService {
    static final int MAX_FILES = 10;
    /** The insurer's documents can be large scans: 20 MB each (the join request PDFs stay at 5 MB). */
    static final int MAX_FILE_BYTES = 20 * 1024 * 1024;

    private final PolicyRepository policies;
    private final PolicyClaimFileRepository files;
    private final People people;
    private final OfficeTime time;

    public PolicyClaimService(PolicyRepository policies, PolicyClaimFileRepository files, People people, OfficeTime time) {
        this.policies = policies;
        this.files = files;
        this.people = people;
        this.time = time;
    }

    @Transactional
    public PolicyResponse save(CurrentUser user, Long policyId, ClaimGuideRequest req) {
        people.requireAdmin(user);
        Policy p = policy(policyId);
        p.setClaimSteps(lines(req.steps(), "step"));
        p.setClaimDocuments(lines(req.documents(), "document"));
        p.setUpdatedAt(time.now());
        return PolicyService.toResponse(p);
    }

    /** Adds a PDF to the policy's "How to claim" documents (up to 10, 20 MB each). */
    @Transactional
    public PolicyResponse upload(CurrentUser user, Long policyId, PdfUpload req) {
        people.requireAdmin(user);
        Policy p = policy(policyId);
        if (p.getClaimFiles().size() >= MAX_FILES) throw new BadRequestException("A policy can have up to " + MAX_FILES + " claim documents");
        byte[] bytes = PublicPolicyService.pdf(req.fileName(), req.data(), MAX_FILE_BYTES);
        PolicyClaimFile f = new PolicyClaimFile();
        f.setPolicyId(p.getId());
        f.setFileName(req.fileName().trim());
        f.setSizeBytes(bytes.length);
        f.setData(bytes);
        f.setUploadedAt(time.now());
        files.save(f);
        List<ClaimFile> list = new ArrayList<>(p.getClaimFiles());
        list.add(new ClaimFile(f.getId(), f.getFileName(), f.getSizeBytes()));
        p.setClaimFiles(list);
        p.setUpdatedAt(time.now());
        return PolicyService.toResponse(p);
    }

    @Transactional
    public PolicyResponse remove(CurrentUser user, Long policyId, Long fileId) {
        people.requireAdmin(user);
        Policy p = policy(policyId);
        PolicyClaimFile f = files.findByIdAndPolicyId(fileId, policyId).orElseThrow(() -> NotFoundException.of("Claim document"));
        files.delete(f);
        p.setClaimFiles(new ArrayList<>(p.getClaimFiles().stream().filter(c -> !c.id().equals(fileId)).toList()));
        p.setUpdatedAt(time.now());
        return PolicyService.toResponse(p);
    }

    @Transactional(readOnly = true)
    public DocumentResponse file(CurrentUser user, Long policyId, Long fileId) {
        people.requireAdmin(user);
        policy(policyId);
        return document(files.findByIdAndPolicyId(fileId, policyId).orElseThrow(() -> NotFoundException.of("Claim document")));
    }

    static DocumentResponse document(PolicyClaimFile f) {
        return new DocumentResponse(f.getId(), f.getFileName(), "application/pdf", Base64.getEncoder().encodeToString(f.getData()));
    }

    private static List<String> lines(List<String> in, String what) {
        List<String> out = new ArrayList<>();
        for (String s : in) {
            String t = Texts.trimToEmpty(s);
            if (t.isEmpty()) continue;
            if (t.length() > 500) throw new BadRequestException("Each " + what + " must be 500 characters or fewer");
            out.add(t);
        }
        return out;
    }

    private Policy policy(Long id) {
        return policies.findById(id).orElseThrow(() -> NotFoundException.of("Policy"));
    }
}
