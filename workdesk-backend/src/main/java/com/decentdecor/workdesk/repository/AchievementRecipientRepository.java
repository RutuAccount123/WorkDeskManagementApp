package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.AchievementRecipient;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

/** Table: achievement_recipient. */
public interface AchievementRecipientRepository extends JpaRepository<AchievementRecipient, Long> {
    /** My awards I have not seen the congratulations for yet, oldest first. */
    List<AchievementRecipient> findByEmployeeIdAndSeenAtIsNullOrderByIdAsc(Long employeeId);
}
