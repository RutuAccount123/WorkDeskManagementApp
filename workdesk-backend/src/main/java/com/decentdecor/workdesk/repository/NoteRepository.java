package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.Note;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

/** Table: note. Always looked up with the owner, so nobody reaches someone else's note. */
public interface NoteRepository extends JpaRepository<Note, Long> {
    List<Note> findByOwnerIdOrderByPinnedDescUpdatedAtDesc(Long ownerId);

    Optional<Note> findByIdAndOwnerId(Long id, Long ownerId);
}
