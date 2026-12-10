package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.LeaveRequest;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Table: leave_request. */
public interface LeaveRequestRepository extends JpaRepository<LeaveRequest, Long> {

    List<LeaveRequest> findByEmployeeIdOrderByCreatedAtDesc(Long employeeId);

    List<LeaveRequest> findAllByOrderByCreatedAtDesc();

    List<LeaveRequest> findByStatus(String status);

    /** Waiting or approved requests of these types (for balances and the one-weekly-off-a-week rule). */
    @Query("select r from LeaveRequest r where r.employee.id = :employeeId and r.status in ('PENDING', 'APPROVED')")
    List<LeaveRequest> findLiveFor(@Param("employeeId") Long employeeId);

    @Query("select r from LeaveRequest r where r.status in ('PENDING', 'APPROVED')")
    List<LeaveRequest> findAllLive();

    /** Requests where this person is the reporting person. */
    List<LeaveRequest> findByReportingIdOrderByCreatedAtDesc(Long reportingId);

    boolean existsByReportingId(Long reportingId);

    /** Waiting for the leave approver: the reporting person has approved, or there is no reporting step. */
    @Query("select count(r) from LeaveRequest r where r.status = 'PENDING' and (r.reportingStatus is null or r.reportingStatus = 'APPROVED')")
    long countWaitingForApprover();

    /** Waiting for this reporting person. */
    @Query("select count(r) from LeaveRequest r where r.status = 'PENDING' and r.reportingStatus = 'PENDING' and r.reporting.id = :reportingId")
    long countWaitingForReporting(@Param("reportingId") Long reportingId);

    /** Waiting requests of this person that share a day with from..to. */
    @Query("select r from LeaveRequest r where r.employee.id = :employeeId and r.status = 'PENDING' "
            + "and r.startDate <= :to and r.endDate >= :from")
    List<LeaveRequest> findPendingTouching(@Param("employeeId") Long employeeId, @Param("from") LocalDate from, @Param("to") LocalDate to);
}
