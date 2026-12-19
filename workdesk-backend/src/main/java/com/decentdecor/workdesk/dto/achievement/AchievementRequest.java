package com.decentdecor.workdesk.dto.achievement;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * POST /api/achievements: the award, and who gets it: either people (personIds) or a whole team (department).
 * team: when a department is given, the award goes to every active person in it.
 */
public record AchievementRequest(
        @NotBlank(message = "Give the award a title") @Size(max = 150, message = "Title is too long (150 characters at most)") String title,
        @NotBlank(message = "Choose a badge") String badge,
        @Size(max = 2000, message = "Message is too long (2000 characters at most)") String message,
        @Size(max = 200, message = "Choose 200 people at most") List<Long> personIds,
        @Size(max = 80) String department) {
}
