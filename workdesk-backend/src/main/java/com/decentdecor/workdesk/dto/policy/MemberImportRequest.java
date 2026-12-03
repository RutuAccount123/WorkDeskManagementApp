package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Many members at once (rows pasted from Excel). All or nothing. */
public record MemberImportRequest(
        @NotEmpty(message = "There are no members to add")
        @Size(max = 2000, message = "Add at most 2000 members at a time") List<@Valid @NotNull MemberRequest> members) {
}
