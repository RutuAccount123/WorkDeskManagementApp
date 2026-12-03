package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Sent from the share link. confirmed: one answer per checklist point (all must be true).
 * documents: the PDFs, each for one point (criterionIndex).
 */
public record PublicJoinRequest(
        @NotBlank(message = "Write your full name")
        @Size(max = 160, message = "Name: must be 160 characters or fewer") String fullName,
        @NotBlank(message = "Write your phone number")
        @Size(max = 30, message = "Phone: must be 30 characters or fewer") String phone,
        List<Boolean> confirmed,
        @Size(max = 10, message = "Send at most 10 PDF files") List<@Valid @NotNull Upload> documents) {

    public record Upload(
            int criterionIndex,
            @NotBlank(message = "fileName: required") @Size(max = 200, message = "File name: must be 200 characters or fewer") String fileName,
            @Size(max = 100) String contentType,
            @NotBlank(message = "Choose a PDF file") String data) {
    }
}
