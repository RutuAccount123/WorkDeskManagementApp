package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** One PDF file (data = Base64). */
public record PdfUpload(
        @NotBlank(message = "fileName: required") @Size(max = 200, message = "File name: must be 200 characters or fewer") String fileName,
        @NotBlank(message = "Choose a PDF file") String data) {
}
