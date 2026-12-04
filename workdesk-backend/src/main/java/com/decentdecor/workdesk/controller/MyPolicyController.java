package com.decentdecor.workdesk.controller;

import com.decentdecor.workdesk.dto.policy.DocumentResponse;
import com.decentdecor.workdesk.dto.policy.InviteAnswer;
import com.decentdecor.workdesk.dto.policy.InviteResponse;
import com.decentdecor.workdesk.dto.policy.MyPolicyResponse;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.MyPolicyService;
import com.decentdecor.workdesk.service.PolicyInviteService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** "My policies": the policies the signed-in person is a member of (name + employee code). Anyone signed in. */
@RestController
@RequestMapping("/api/my-policies")
public class MyPolicyController {
    private final MyPolicyService service;
    private final PolicyInviteService invites;

    public MyPolicyController(MyPolicyService service, PolicyInviteService invites) {
        this.service = service;
        this.invites = invites;
    }

    /** Eligibility checklists sent to me to fill (waiting ones first), with the reply-by date. */
    @GetMapping("/requests")
    public ResponseEntity<List<InviteResponse>> requests(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(invites.mine(me));
    }

    @PostMapping("/requests/{inviteId}")
    public ResponseEntity<InviteResponse> answer(@AuthenticationPrincipal CurrentUser me, @PathVariable Long inviteId,
                                                 @Valid @RequestBody InviteAnswer answer) {
        return ResponseEntity.ok(invites.answer(me, inviteId, answer));
    }

    @GetMapping
    public ResponseEntity<List<MyPolicyResponse>> list(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.list(me));
    }

    @GetMapping("/{id}")
    public ResponseEntity<MyPolicyResponse> get(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id) {
        return ResponseEntity.ok(service.get(me, id));
    }

    /** One of the policy's "How to claim" PDFs. */
    @GetMapping("/{id}/claim-files/{fileId}")
    public ResponseEntity<DocumentResponse> claimFile(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id,
                                                      @PathVariable Long fileId) {
        return ResponseEntity.ok(service.claimFile(me, id, fileId));
    }
}
