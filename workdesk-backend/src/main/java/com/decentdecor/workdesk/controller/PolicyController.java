package com.decentdecor.workdesk.controller;

import com.decentdecor.workdesk.dto.policy.PolicyImportRequest;
import com.decentdecor.workdesk.dto.policy.PolicyRequest;
import com.decentdecor.workdesk.dto.policy.PolicyResponse;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.PolicyReminderService;
import com.decentdecor.workdesk.service.PolicyService;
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

/** Policies tab: company insurance policies. Admins only. */
@RestController
@RequestMapping("/api/policies")
public class PolicyController {
    private final PolicyService policyService;
    private final PolicyReminderService reminders;

    public PolicyController(PolicyService policyService, PolicyReminderService reminders) {
        this.policyService = policyService;
        this.reminders = reminders;
    }

    @GetMapping
    public ResponseEntity<List<PolicyResponse>> list(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(policyService.list(me));
    }

    @GetMapping("/{id}")
    public ResponseEntity<PolicyResponse> get(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id) {
        return ResponseEntity.ok(policyService.get(me, id));
    }

    @PostMapping
    public ResponseEntity<PolicyResponse> create(@AuthenticationPrincipal CurrentUser me, @Valid @RequestBody PolicyRequest request) {
        PolicyResponse saved = policyService.create(me, request);
        reminders.runReminders();   // a policy due soon gets its reminder at once
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    /** Many rows at once (pasted from Excel). All or nothing. */
    @PostMapping("/import")
    public ResponseEntity<List<PolicyResponse>> importAll(@AuthenticationPrincipal CurrentUser me,
                                                          @Valid @RequestBody PolicyImportRequest request) {
        List<PolicyResponse> saved = policyService.importAll(me, request);
        reminders.runReminders();
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PutMapping("/{id}")
    public ResponseEntity<PolicyResponse> update(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id,
                                                 @Valid @RequestBody PolicyRequest request) {
        PolicyResponse saved = policyService.update(me, id, request);
        reminders.runReminders();
        return ResponseEntity.ok(saved);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id) {
        policyService.delete(me, id);
        return ResponseEntity.noContent().build();
    }
}
