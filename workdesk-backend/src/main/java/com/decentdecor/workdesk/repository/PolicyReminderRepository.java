package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.PolicyReminder;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PolicyReminderRepository extends JpaRepository<PolicyReminder, Long> {

    @EntityGraph(attributePaths = "policy")
    List<PolicyReminder> findAllByOrderByCreatedAtDescIdDesc(Pageable page);

    @EntityGraph(attributePaths = "policy")
    List<PolicyReminder> findByPolicyIdOrderByCreatedAtDescIdDesc(Long policyId);

    long countByReadAtIsNull();

    List<PolicyReminder> findByReadAtIsNull();
}
