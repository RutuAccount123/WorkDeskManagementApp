package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Map;

/**
 * Add or edit a policy member (or one imported row). fields: values of the policy's member columns,
 * e.g. { "Phone": "98200 11111", "Relation": "Spouse" }; columns the policy does not have are refused.
 */
public record MemberRequest(
        @NotBlank(message = "Write the member's name")
        @Size(max = 160, message = "Name: must be 160 characters or fewer") String fullName,
        Map<String, String> fields) {
}
