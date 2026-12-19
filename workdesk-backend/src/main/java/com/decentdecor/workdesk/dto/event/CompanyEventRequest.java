package com.decentdecor.workdesk.dto.event;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalTime;

/**
 * POST / PUT /api/company-events: what, when (date; times optional), where and the details; notify: tell everyone now.
 * image: a new picture (Base64), or null to keep the current one; removeImage: take the picture off.
 */
public record CompanyEventRequest(
        @NotBlank(message = "Give the event a title") @Size(max = 150, message = "Title is too long (150 characters at most)") String title,
        @NotBlank(message = "Choose the kind of event") String kind,
        @NotNull(message = "Choose the date") LocalDate date,
        LocalTime startTime,
        LocalTime endTime,
        @Size(max = 200, message = "Place is too long (200 characters at most)") String place,
        @Size(max = 4000, message = "Details are too long (4000 characters at most)") String details,
        @JsonProperty("notify") Boolean announce,
        String image,
        Boolean removeImage) {
}
