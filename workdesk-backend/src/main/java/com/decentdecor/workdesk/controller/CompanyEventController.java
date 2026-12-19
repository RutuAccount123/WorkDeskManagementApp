package com.decentdecor.workdesk.controller;

import com.decentdecor.workdesk.dto.event.CompanyEventRequest;
import com.decentdecor.workdesk.dto.event.CompanyEventResponse;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.CompanyEventService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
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

/** Upcoming company events. Everyone sees them; admins post, change and remove them. */
@RestController
@RequestMapping("/api/company-events")
public class CompanyEventController {
    private final CompanyEventService service;

    public CompanyEventController(CompanyEventService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<Map<String, List<CompanyEventResponse>>> list(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.list(me));
    }

    @PostMapping
    public ResponseEntity<CompanyEventResponse> create(@AuthenticationPrincipal CurrentUser me, @Valid @RequestBody CompanyEventRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(me, request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<CompanyEventResponse> update(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id,
                                                       @Valid @RequestBody CompanyEventRequest request) {
        return ResponseEntity.ok(service.update(me, id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id) {
        service.delete(me, id);
        return ResponseEntity.noContent().build();
    }
}
