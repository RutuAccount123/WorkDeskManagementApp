package com.decentdecor.workdesk.controller;

import com.decentdecor.workdesk.entity.StoredImage;
import com.decentdecor.workdesk.service.ImageService;
import java.time.Duration;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** Pictures of events and bulletin posts, for any signed-in person. An image never changes (a new upload gets a new id). */
@RestController
public class ImageController {
    private final ImageService images;

    public ImageController(ImageService images) {
        this.images = images;
    }

    @GetMapping("/api/images/{id}")
    public ResponseEntity<byte[]> get(@PathVariable Long id) {
        StoredImage img = images.get(id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(img.getContentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox")
                .header("X-Content-Type-Options", "nosniff")
                .body(img.getData());
    }
}
