package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.PolicyJoinRequest;
import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PolicyJoinRequestRepository extends JpaRepository<PolicyJoinRequest, Long> {

    @EntityGraph(attributePaths = {"documents", "decidedBy", "employee"})
    List<PolicyJoinRequest> findByPolicyIdOrderBySubmittedAtDescIdDesc(Long policyId);

    long countByPolicyIdAndStatus(Long policyId, String status);
}
