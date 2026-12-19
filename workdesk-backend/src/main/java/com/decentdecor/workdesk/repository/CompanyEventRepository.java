package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.CompanyEvent;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

/** Table: company_event. */
public interface CompanyEventRepository extends JpaRepository<CompanyEvent, Long> {
    List<CompanyEvent> findByEventDateGreaterThanEqualOrderByEventDateAscStartTimeAscIdAsc(LocalDate from);

    List<CompanyEvent> findTop50ByEventDateLessThanOrderByEventDateDescIdDesc(LocalDate before);

    List<CompanyEvent> findByEventDateAndReminderSentFalse(LocalDate day);
}
