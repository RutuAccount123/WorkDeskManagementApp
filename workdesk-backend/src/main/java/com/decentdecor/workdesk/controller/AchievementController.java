package com.decentdecor.workdesk.controller;

import com.decentdecor.workdesk.dto.achievement.AchievementRequest;
import com.decentdecor.workdesk.dto.achievement.AchievementResponse;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.AchievementService;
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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Events: rewards and appraisals. Everyone sees the wall; admins give awards. */
@RestController
@RequestMapping("/api/achievements")
public class AchievementController {
    private final AchievementService service;

    public AchievementController(AchievementService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<List<AchievementResponse>> wall(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.wall(me));
    }

    @GetMapping("/unseen")
    public ResponseEntity<List<AchievementResponse>> unseen(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.unseen(me));
    }

    @PostMapping("/seen")
    public ResponseEntity<Map<String, Integer>> seen(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.markSeen(me));
    }

    @PostMapping
    public ResponseEntity<AchievementResponse> give(@AuthenticationPrincipal CurrentUser me, @Valid @RequestBody AchievementRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.give(me, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id) {
        service.delete(me, id);
        return ResponseEntity.noContent().build();
    }
}
