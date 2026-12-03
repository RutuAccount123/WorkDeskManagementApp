package com.decentdecor.workdesk.dto.policy;

/** One PDF with its contents (data = Base64). */
public record DocumentResponse(Long id, String fileName, String contentType, String data) {
}
