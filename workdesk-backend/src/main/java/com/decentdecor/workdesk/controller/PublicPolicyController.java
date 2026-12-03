package com.decentdecor.workdesk.controller;

import com.decentdecor.workdesk.dto.policy.PublicJoinRequest;
import com.decentdecor.workdesk.dto.policy.PublicPolicyResponse;
import com.decentdecor.workdesk.service.PublicPolicyService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Policy share links (/p/{token}). Open to everyone (no sign-in): the secret token is the permission. */
@RestController
@RequestMapping("/api/public/policies")
public class PublicPolicyController {
    private final PublicPolicyService service;

    public PublicPolicyController(PublicPolicyService service) {
        this.service = service;
    }

    @GetMapping("/{token}")
    public ResponseEntity<PublicPolicyResponse> get(@PathVariable String token) {
        return ResponseEntity.ok(service.get(token));
    }

    @PostMapping("/{token}")
    public ResponseEntity<Void> submit(@PathVariable String token, @Valid @RequestBody PublicJoinRequest request,
                                       HttpServletRequest http) {
        service.submit(token, request, http.getRemoteAddr());
        return ResponseEntity.status(201).build();
    }
}
