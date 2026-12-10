package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.LeaveSetting;
import org.springframework.data.jpa.repository.JpaRepository;

/** Table: leave_setting (one row). */
public interface LeaveSettingRepository extends JpaRepository<LeaveSetting, Short> {
}
