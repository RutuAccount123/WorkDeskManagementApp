package com.decentdecor.workdesk.dto.note;

import com.decentdecor.workdesk.dto.common.PersonRef;
import java.time.Instant;

/** A note someone sent me: a copy as it was when sent, with their message. read: I have opened it. */
public record ReceivedNoteResponse(Long id, PersonRef from, String title, String body, String message, Instant sentAt, boolean read) {
}
