package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Policy reminder settings (for all policies).
 * daysBefore: remind this many days before the due date, e.g. [30, 15, 8]. onExpiry: also when it has expired.
 * emails: who gets the reminder emails (each policy can add more people of its own).
 * emailReady (answer only): the server can send email.
 */
public record PolicyReminderSettings(
        @NotNull(message = "Choose when to remind") @Size(max = 10, message = "Choose at most 10 reminder days") List<@NotNull Integer> daysBefore,
        boolean onExpiry,
        @Size(max = 1000, message = "Emails: must be 1000 characters or fewer") String emails,
        Boolean emailReady) {
}
