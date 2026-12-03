package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.policy.ClaimGuideRequest;
import com.decentdecor.workdesk.dto.policy.DocumentResponse;
import com.decentdecor.workdesk.dto.policy.PdfUpload;
import com.decentdecor.workdesk.dto.policy.PolicyResponse;
import com.decentdecor.workdesk.entity.Policy;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.exception.NotFoundException;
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

/** "How to claim" for a policy: steps, documents needed, and optionally the insurer's own PDF. Main admins only. */
@Service
public class PolicyClaimService {
    private final PolicyRepository policies;
    private final People people;
    private final OfficeTime time;

    public PolicyClaimService(PolicyRepository policies, People people, OfficeTime time) {
        this.policies = policies;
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

    @Transactional
    public PolicyResponse uploadPdf(CurrentUser user, Long policyId, PdfUpload req) {
        people.requireAdmin(user);
        Policy p = policy(policyId);
        p.setClaimPdf(PublicPolicyService.pdf(req.fileName(), req.data()));
        p.setClaimPdfName(req.fileName().trim());
        p.setUpdatedAt(time.now());
        return PolicyService.toResponse(p);
    }

    @Transactional
    public PolicyResponse removePdf(CurrentUser user, Long policyId) {
        people.requireAdmin(user);
        Policy p = policy(policyId);
        p.setClaimPdf(null);
        p.setClaimPdfName(null);
        p.setUpdatedAt(time.now());
        return PolicyService.toResponse(p);
    }

    @Transactional(readOnly = true)
    public DocumentResponse pdf(CurrentUser user, Long policyId) {
        people.requireAdmin(user);
        Policy p = policy(policyId);
        if (p.getClaimPdf() == null) throw NotFoundException.of("Claim PDF");
        return new DocumentResponse(p.getId(), p.getClaimPdfName(), "application/pdf", Base64.getEncoder().encodeToString(p.getClaimPdf()));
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
