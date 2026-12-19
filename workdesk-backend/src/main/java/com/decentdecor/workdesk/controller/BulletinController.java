package com.decentdecor.workdesk.controller;

import com.decentdecor.workdesk.dto.bulletin.BulletinRequest;
import com.decentdecor.workdesk.dto.bulletin.BulletinResponse;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.BulletinService;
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

/** The bulletin board. Everyone reads it; admins post, change and remove. */
@RestController
@RequestMapping("/api/bulletins")
public class BulletinController {
    private final BulletinService service;

    public BulletinController(BulletinService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<List<BulletinResponse>> list(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.list(me));
    }

    @PostMapping
    public ResponseEntity<BulletinResponse> create(@AuthenticationPrincipal CurrentUser me, @Valid @RequestBody BulletinRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(me, request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<BulletinResponse> update(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id,
                                                   @Valid @RequestBody BulletinRequest request) {
        return ResponseEntity.ok(service.update(me, id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id) {
        service.delete(me, id);
        return ResponseEntity.noContent().build();
    }
}
