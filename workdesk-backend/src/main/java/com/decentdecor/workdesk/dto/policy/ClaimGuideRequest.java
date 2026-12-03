package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** How to claim a policy: the steps in order, and the documents needed. Empty lines are dropped. */
public record ClaimGuideRequest(
        @NotNull(message = "steps: required") @Size(max = 40, message = "At most 40 steps") List<String> steps,
        @NotNull(message = "documents: required") @Size(max = 60, message = "At most 60 documents") List<String> documents) {
}
