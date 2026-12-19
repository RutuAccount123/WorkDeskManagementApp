package com.decentdecor.workdesk.dto.event;

import com.decentdecor.workdesk.dto.common.PersonRef;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;

/** A company event. imageId: its picture (GET /api/images/{id}) or null. daysAway: 0 today, 1 tomorrow, negative when past. canEdit: I may change or remove it. */
public record CompanyEventResponse(Long id, String title, String kind, LocalDate date, LocalTime startTime, LocalTime endTime,
                                   String place, String details, Long imageId, PersonRef createdBy, Instant createdAt, long daysAway,
                                   boolean canEdit) {
}
