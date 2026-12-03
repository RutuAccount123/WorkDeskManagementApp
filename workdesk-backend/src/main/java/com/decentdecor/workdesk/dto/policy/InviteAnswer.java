package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import com.decentdecor.workdesk.dto.policy.PublicJoinRequest.Upload;
import java.util.List;

/** An employee's answer to a policy request: one confirmation per point, the PDFs, and their phone (if not on their profile). */
public record InviteAnswer(
        List<Boolean> confirmed,
        @Size(max = 10, message = "Send at most 10 PDF files") List<@Valid @NotNull Upload> documents,
        @Size(max = 30, message = "Phone: must be 30 characters or fewer") String phone) {
}
