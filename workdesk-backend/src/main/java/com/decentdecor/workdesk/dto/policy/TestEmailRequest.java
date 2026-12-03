package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Send a test email to check the mail settings. */
public record TestEmailRequest(@NotBlank(message = "Write an email address") @Size(max = 254) String to) {
}
