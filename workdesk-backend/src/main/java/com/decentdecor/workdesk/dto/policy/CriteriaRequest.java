package com.decentdecor.workdesk.dto.policy;

import com.decentdecor.workdesk.entity.json.PolicyCriterion;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** A policy's eligibility checklist: [{ text, needsDocument }]. */
public record CriteriaRequest(
        @NotNull(message = "criteria: required")
        @Size(max = 30, message = "A policy can have up to 30 points") List<@NotNull PolicyCriterion> criteria) {
}
