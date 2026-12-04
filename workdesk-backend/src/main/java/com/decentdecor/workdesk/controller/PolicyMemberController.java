package com.decentdecor.workdesk.controller;

import com.decentdecor.workdesk.dto.policy.ClaimGuideRequest;
import com.decentdecor.workdesk.dto.policy.CriteriaRequest;
import com.decentdecor.workdesk.dto.policy.PdfUpload;
import com.decentdecor.workdesk.dto.policy.DocumentResponse;
import com.decentdecor.workdesk.dto.policy.InviteRequest;
import com.decentdecor.workdesk.dto.policy.InviteResponse;
import com.decentdecor.workdesk.dto.policy.JoinRequestResponse;
import com.decentdecor.workdesk.dto.policy.MemberColumnsRequest;
import com.decentdecor.workdesk.dto.policy.MemberImportRequest;
import com.decentdecor.workdesk.dto.policy.MemberRequest;
import com.decentdecor.workdesk.dto.policy.MemberResponse;
import com.decentdecor.workdesk.dto.policy.PolicyResponse;
import com.decentdecor.workdesk.dto.policy.RejectRequest;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.PolicyClaimService;
import com.decentdecor.workdesk.service.PolicyInviteService;
import com.decentdecor.workdesk.service.PolicyMemberService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** A policy's eligibility checklist, share link, join requests, members and claim guide. Main admins only. */
@RestController
@RequestMapping("/api/policies/{policyId}")
public class PolicyMemberController {
    private final PolicyMemberService service;
    private final PolicyClaimService claims;
    private final PolicyInviteService invites;

    public PolicyMemberController(PolicyMemberService service, PolicyClaimService claims, PolicyInviteService invites) {
        this.service = service;
        this.claims = claims;
        this.invites = invites;
    }

    /** Send the eligibility checklist to employees in Work Desk (they fill it under My policies -> Requests). */
    @PostMapping("/invites")
    public ResponseEntity<List<InviteResponse>> sendInvites(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                            @Valid @RequestBody InviteRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(invites.send(me, policyId, request));
    }

    @GetMapping("/invites")
    public ResponseEntity<List<InviteResponse>> invites(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId) {
        return ResponseEntity.ok(invites.listForPolicy(me, policyId));
    }

    /** Take back a request nobody answered yet. */
    @DeleteMapping("/invites/{inviteId}")
    public ResponseEntity<InviteResponse> cancelInvite(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                       @PathVariable Long inviteId) {
        return ResponseEntity.ok(invites.cancel(me, policyId, inviteId));
    }

    /** How to claim: steps and documents needed. */
    @PutMapping("/claim-guide")
    public ResponseEntity<PolicyResponse> claimGuide(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                     @Valid @RequestBody ClaimGuideRequest request) {
        return ResponseEntity.ok(claims.save(me, policyId, request));
    }

    /** Add a "How to claim" PDF (claim form, insurer's guide...); employees on the policy can open it. */
    @PostMapping("/claim-guide/files")
    public ResponseEntity<PolicyResponse> uploadClaimFile(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                          @Valid @RequestBody PdfUpload request) {
        return ResponseEntity.ok(claims.upload(me, policyId, request));
    }

    @GetMapping("/claim-guide/files/{fileId}")
    public ResponseEntity<DocumentResponse> claimFile(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                      @PathVariable Long fileId) {
        return ResponseEntity.ok(claims.file(me, policyId, fileId));
    }

    @DeleteMapping("/claim-guide/files/{fileId}")
    public ResponseEntity<PolicyResponse> removeClaimFile(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                          @PathVariable Long fileId) {
        return ResponseEntity.ok(claims.remove(me, policyId, fileId));
    }

    @PutMapping("/criteria")
    public ResponseEntity<PolicyResponse> criteria(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                   @Valid @RequestBody CriteriaRequest request) {
        return ResponseEntity.ok(service.saveCriteria(me, policyId, request));
    }

    /** Turn the share link on, or give it a new address (the old one stops working). */
    @PostMapping("/share-link")
    public ResponseEntity<PolicyResponse> shareLink(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId) {
        return ResponseEntity.ok(service.newShareLink(me, policyId));
    }

    @DeleteMapping("/share-link")
    public ResponseEntity<PolicyResponse> stopSharing(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId) {
        return ResponseEntity.ok(service.stopSharing(me, policyId));
    }

    @GetMapping("/requests")
    public ResponseEntity<List<JoinRequestResponse>> requests(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId) {
        return ResponseEntity.ok(service.requests(me, policyId));
    }

    @GetMapping("/requests/{requestId}/documents/{documentId}")
    public ResponseEntity<DocumentResponse> document(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                     @PathVariable Long requestId, @PathVariable Long documentId) {
        return ResponseEntity.ok(service.document(me, policyId, requestId, documentId));
    }

    @PostMapping("/requests/{requestId}/accept")
    public ResponseEntity<MemberResponse> accept(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                 @PathVariable Long requestId) {
        return ResponseEntity.ok(service.accept(me, policyId, requestId));
    }

    @PostMapping("/requests/{requestId}/reject")
    public ResponseEntity<JoinRequestResponse> reject(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                      @PathVariable Long requestId,
                                                      @Valid @RequestBody(required = false) RejectRequest request) {
        return ResponseEntity.ok(service.reject(me, policyId, requestId, request == null ? null : request.reason()));
    }

    @GetMapping("/members")
    public ResponseEntity<List<MemberResponse>> members(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId) {
        return ResponseEntity.ok(service.members(me, policyId));
    }

    @PostMapping("/members")
    public ResponseEntity<MemberResponse> addMember(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                    @Valid @RequestBody MemberRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.addMember(me, policyId, request));
    }

    /** Rows from an Excel file (or pasted). All or nothing. */
    @PostMapping("/members/import")
    public ResponseEntity<List<MemberResponse>> importMembers(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                              @Valid @RequestBody MemberImportRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.importMembers(me, policyId, request));
    }

    /** The member list's columns: add, rename, reorder, delete (Name always stays). */
    @PutMapping("/member-columns")
    public ResponseEntity<PolicyResponse> memberColumns(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                        @Valid @RequestBody MemberColumnsRequest request) {
        return ResponseEntity.ok(service.saveColumns(me, policyId, request));
    }

    @PutMapping("/members/{memberId}")
    public ResponseEntity<MemberResponse> updateMember(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                                       @PathVariable Long memberId, @Valid @RequestBody MemberRequest request) {
        return ResponseEntity.ok(service.updateMember(me, policyId, memberId, request));
    }

    @DeleteMapping("/members/{memberId}")
    public ResponseEntity<Void> removeMember(@AuthenticationPrincipal CurrentUser me, @PathVariable Long policyId,
                                             @PathVariable Long memberId) {
        service.removeMember(me, policyId, memberId);
        return ResponseEntity.noContent().build();
    }
}
