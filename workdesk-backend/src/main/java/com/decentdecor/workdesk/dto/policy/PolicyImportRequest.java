package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Add many policies at once (rows pasted from Excel). All or nothing. */
public record PolicyImportRequest(
        @NotEmpty(message = "There are no policies to add")
        @Size(max = 1000, message = "Add at most 1000 policies at a time") List<@Valid @NotNull PolicyRequest> policies) {
}
