package com.decentdecor.workdesk.dto.achievement;

import com.decentdecor.workdesk.dto.common.PersonRef;
import java.time.Instant;
import java.util.List;

/** An award on the Events wall. mine: I am one of the people who got it. canDelete: I may remove it. */
public record AchievementResponse(Long id, String title, String badge, String message, String team, PersonRef givenBy,
                                  Instant createdAt, List<PersonRef> recipients, boolean mine, boolean canDelete) {
}
