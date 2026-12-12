package com.decentdecor.workdesk.dto.note;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

/** POST /api/notes/{id}/send: who gets a copy (1 to 20 people) and an optional message. */
public record NoteSendRequest(
        @NotEmpty(message = "Choose who to send it to") @Size(max = 20, message = "Send to 20 people at most") List<Long> toIds,
        @Size(max = 1000, message = "Message is too long (1000 characters at most)") String message) {
}
