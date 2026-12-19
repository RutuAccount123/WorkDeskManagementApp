package com.decentdecor.workdesk.dto.bulletin;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * POST / PUT /api/bulletins: a title and a picture (required); points (one per line) are optional. image: a new
 * picture (Base64), or null to keep the current one; removeImage: take the picture off (not allowed: a post needs one).
 */
public record BulletinRequest(
        @NotBlank(message = "Give the post a title") @Size(max = 150, message = "Title is too long (150 characters at most)") String title,
        @Size(max = 4000, message = "Points are too long (4000 characters at most)") String points,
        String image,
        Boolean removeImage) {
}
