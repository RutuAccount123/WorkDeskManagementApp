package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.constraints.Size;

public record RejectRequest(@Size(max = 500, message = "Reason: must be 500 characters or fewer") String reason) {
}
