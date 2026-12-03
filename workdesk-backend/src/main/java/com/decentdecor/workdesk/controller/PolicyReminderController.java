package com.decentdecor.workdesk.controller;

import com.decentdecor.workdesk.dto.policy.PolicyReminderResponse;
import com.decentdecor.workdesk.dto.policy.PolicyReminderSettings;
import com.decentdecor.workdesk.dto.policy.TestEmailRequest;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.PolicyReminderService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Policy reminders: the Notifications tab and the reminder settings on the Policies page. Main admins only. */
@RestController
@RequestMapping("/api/policies")
public class PolicyReminderController {
    private final PolicyReminderService reminders;

    public PolicyReminderController(PolicyReminderService reminders) {
        this.reminders = reminders;
    }

    /** ?policyId= : only that policy's notices. */
    @GetMapping("/reminders")
    public ResponseEntity<List<PolicyReminderResponse>> list(@AuthenticationPrincipal CurrentUser me,
                                                             @RequestParam(required = false) Long policyId) {
        return ResponseEntity.ok(reminders.list(me, policyId));
    }

    @GetMapping("/reminders/unread-count")
    public ResponseEntity<Map<String, Long>> unread(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(Map.of("count", reminders.unreadCount(me)));
    }

    @PostMapping("/reminders/read")
    public ResponseEntity<Void> markAllRead(@AuthenticationPrincipal CurrentUser me) {
        reminders.markAllRead(me);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/reminder-settings")
    public ResponseEntity<PolicyReminderSettings> settings(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(reminders.settings(me));
    }

    @PutMapping("/reminder-settings")
    public ResponseEntity<PolicyReminderSettings> saveSettings(@AuthenticationPrincipal CurrentUser me,
                                                               @Valid @RequestBody PolicyReminderSettings request) {
        return ResponseEntity.ok(reminders.saveSettings(me, request));
    }

    @PostMapping("/reminder-settings/test-email")
    public ResponseEntity<Void> testEmail(@AuthenticationPrincipal CurrentUser me, @Valid @RequestBody TestEmailRequest request) {
        reminders.sendTestEmail(me, request.to());
        return ResponseEntity.noContent().build();
    }
}
