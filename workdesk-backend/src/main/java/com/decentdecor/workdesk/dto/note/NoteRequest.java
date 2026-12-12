package com.decentdecor.workdesk.dto.note;

import jakarta.validation.constraints.Size;

/** POST / PUT /api/notes: a title and / or the text (at least one), and whether it stays at the top. */
public record NoteRequest(
        @Size(max = 200, message = "Title is too long (200 characters at most)") String title,
        @Size(max = 20000, message = "Note is too long (20000 characters at most)") String body,
        Boolean pinned) {
}
