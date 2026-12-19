package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.Achievement;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

/** Table: achievement. */
public interface AchievementRepository extends JpaRepository<Achievement, Long> {
    List<Achievement> findAllByOrderByCreatedAtDescIdDesc(Pageable page);
}
