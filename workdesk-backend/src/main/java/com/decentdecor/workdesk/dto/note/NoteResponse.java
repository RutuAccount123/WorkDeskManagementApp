package com.decentdecor.workdesk.dto.note;

import java.time.Instant;

/** One of my notes. */
public record NoteResponse(Long id, String title, String body, boolean pinned, Instant createdAt, Instant updatedAt) {
}
