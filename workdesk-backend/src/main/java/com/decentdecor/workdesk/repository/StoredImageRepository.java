package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.StoredImage;
import org.springframework.data.jpa.repository.JpaRepository;

/** Table: stored_image. */
public interface StoredImageRepository extends JpaRepository<StoredImage, Long> {
}
