package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.NoteShare;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

/** Table: note_share. Always looked up with the receiver. */
public interface NoteShareRepository extends JpaRepository<NoteShare, Long> {
    List<NoteShare> findByToIdOrderBySentAtDesc(Long toId);

    Optional<NoteShare> findByIdAndToId(Long id, Long toId);

    long countByToIdAndReadAtIsNull(Long toId);
}
