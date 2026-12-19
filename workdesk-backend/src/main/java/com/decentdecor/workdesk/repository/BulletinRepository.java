package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.Bulletin;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

/** Table: bulletin. */
public interface BulletinRepository extends JpaRepository<Bulletin, Long> {
    List<Bulletin> findTop100ByOrderByCreatedAtDescIdDesc();
}
