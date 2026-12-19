package com.decentdecor.workdesk.dto.bulletin;

import com.decentdecor.workdesk.dto.common.PersonRef;
import java.time.Instant;
import java.util.List;

/** A bulletin post. points: one per line given. imageId: its picture (GET /api/images/{id}) or null. */
public record BulletinResponse(Long id, String title, List<String> points, Long imageId, PersonRef createdBy, Instant createdAt,
                               boolean canEdit) {
}
