package com.decentdecor.workdesk.controller;

import com.decentdecor.workdesk.dto.note.NoteRequest;
import com.decentdecor.workdesk.dto.note.NoteResponse;
import com.decentdecor.workdesk.dto.note.NoteSendRequest;
import com.decentdecor.workdesk.dto.note.ReceivedNoteResponse;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.NoteService;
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

/** My private notes, and notes others sent me. Everything is the signed-in person's own; admins have no view. */
@RestController
@RequestMapping("/api/notes")
public class NoteController {
    private final NoteService service;

    public NoteController(NoteService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<List<NoteResponse>> mine(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.mine(me));
    }

    @PostMapping
    public ResponseEntity<NoteResponse> create(@AuthenticationPrincipal CurrentUser me, @Valid @RequestBody NoteRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(me, request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<NoteResponse> update(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id, @Valid @RequestBody NoteRequest request) {
        return ResponseEntity.ok(service.update(me, id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id) {
        service.delete(me, id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/send")
    public ResponseEntity<Map<String, Integer>> send(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id,
                                                     @Valid @RequestBody NoteSendRequest request) {
        return ResponseEntity.ok(Map.of("sent", service.send(me, id, request)));
    }

    @GetMapping("/received")
    public ResponseEntity<List<ReceivedNoteResponse>> received(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.received(me));
    }

    @GetMapping("/received/unread")
    public ResponseEntity<Map<String, Long>> unread(@AuthenticationPrincipal CurrentUser me) {
        return ResponseEntity.ok(service.unread(me));
    }

    @PostMapping("/received/{id}/read")
    public ResponseEntity<ReceivedNoteResponse> read(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id) {
        return ResponseEntity.ok(service.markRead(me, id));
    }

    @PostMapping("/received/{id}/save")
    public ResponseEntity<NoteResponse> save(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.saveToMine(me, id));
    }

    @DeleteMapping("/received/{id}")
    public ResponseEntity<Void> deleteReceived(@AuthenticationPrincipal CurrentUser me, @PathVariable Long id) {
        service.deleteReceived(me, id);
        return ResponseEntity.noContent().build();
    }
}
