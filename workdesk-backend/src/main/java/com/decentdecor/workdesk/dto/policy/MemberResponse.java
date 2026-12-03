package com.decentdecor.workdesk.dto.policy;

import java.time.Instant;
import java.util.Map;

/**
 * A person covered by a policy. fields: values by column name.
 * joinRequestId: set when added from a share-link request (its PDFs are there).
 */
public record MemberResponse(Long id, String fullName, Map<String, String> fields, Long joinRequestId,
                             String addedBy, Instant addedAt) {
}
