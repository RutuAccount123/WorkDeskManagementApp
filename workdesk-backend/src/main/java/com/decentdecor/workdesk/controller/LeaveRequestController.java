package com.decentdecor.workdesk.controller;

import com.decentdecor.workdesk.dto.leave.JoiningDateRequest;
import com.decentdecor.workdesk.dto.leave.LeaveApplyRequest;
import com.decentdecor.workdesk.dto.leave.LeaveBalanceResponse;
import com.decentdecor.workdesk.dto.leave.LeaveDecisionRequest;
import com.decentdecor.workdesk.dto.leave.LeaveRequestResponse;
import com.decentdecor.workdesk.dto.leave.LeavePolicyRequest;
import com.decentdecor.workdesk.dto.leave.LeaveSettingsRequest;
import com.decentdecor.workdesk.dto.leave.LeaveSettingsResponse;
import com.decentdecor.workdesk.dto.leave.LeaveYearResponse;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.LeaveRequestService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Leave requests: apply, see my requests, and (the leave approver only) approve or reject. */
@RestController
@RequestMapping("/api/leave-requests")
public class LeaveRequestController {
    private final LeaveRequestService service;

    public LeaveRequestController(LeaveRequestService service) {
        this.service = service;
    }

    @GetMapping("/settings")
    public ResponseEntity<LeaveSettingsResponse> settings(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.settings(me));
    }

    @PutMapping("/settings")
    public ResponseEntity<LeaveSettingsResponse> changeSettings(@AuthenticationPrincipal CurrentUser me, @RequestBody LeaveSettingsRequest request) {
        return ResponseEntity.ok(service.changeApprover(me, request.approverId()));
    }

    /** Main admins set the leave policy for everyone (Settings). */
    @PutMapping("/policy")
    public ResponseEntity<LeaveSettingsResponse> changePolicy(@AuthenticationPrincipal CurrentUser me, @RequestBody LeavePolicyRequest request) {
        return ResponseEntity.ok(service.changePolicy(me, request.paidAfterMonths(), request.paidPerMonth()));
    }

    @GetMapping("/mine")
    public ResponseEntity<List<LeaveRequestResponse>> mine(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.mine(me));
    }

    @PostMapping
    public ResponseEntity<LeaveRequestResponse> apply(@AuthenticationPrincipal CurrentUser me, @Valid @RequestBody LeaveApplyRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.apply(me, request));
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<LeaveRequestResponse> cancel(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id) {
        return ResponseEntity.ok(service.cancel(me, id));
    }

    @GetMapping("/to-approve")
    public ResponseEntity<List<LeaveRequestResponse>> toApprove(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.toApprove(me));
    }

    @PostMapping("/{id}/approve")
    public ResponseEntity<LeaveRequestResponse> approve(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id,
                                                        @Valid @RequestBody(required = false) LeaveDecisionRequest request) {
        return ResponseEntity.ok(service.decide(me, id, true, request == null ? null : request.note()));
    }

    @PostMapping("/{id}/reject")
    public ResponseEntity<LeaveRequestResponse> reject(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id,
                                                       @Valid @RequestBody(required = false) LeaveDecisionRequest request) {
        return ResponseEntity.ok(service.decide(me, id, false, request == null ? null : request.note()));
    }

    /** My own leave summary: joining date, paid leave balance, next paid leave. */
    @GetMapping("/balance")
    public ResponseEntity<LeaveBalanceResponse> balance(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.myBalance(me));
    }

    /** Leave dashboard: main admins and the leave approver. */
    @GetMapping("/dashboard")
    public ResponseEntity<List<LeaveBalanceResponse>> dashboard(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.dashboard(me));
    }

    /** Main admins and the leave approver save an employee's joining date. */
    @PutMapping("/joining-date/{employeeId}")
    public ResponseEntity<LeaveBalanceResponse> joiningDate(@AuthenticationPrincipal CurrentUser me, @PathVariable Long employeeId,
                                                            @RequestBody JoiningDateRequest request) {
        return ResponseEntity.ok(service.setJoiningDate(me, employeeId, request.joiningDate()));
    }

    /** One person's leave record for a year, month by month (employeeId: main admins and the approver). */
    @GetMapping("/year")
    public ResponseEntity<LeaveYearResponse> year(@AuthenticationPrincipal CurrentUser me,
                                                  @RequestParam(required = false) Long employeeId,
                                                  @RequestParam(required = false) Integer year) {
        return ResponseEntity.ok(service.year(me, employeeId, year));
    }
}
