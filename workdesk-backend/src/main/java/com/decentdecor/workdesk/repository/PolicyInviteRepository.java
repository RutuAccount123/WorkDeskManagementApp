package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.PolicyInvite;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PolicyInviteRepository extends JpaRepository<PolicyInvite, Long> {

    @EntityGraph(attributePaths = {"employee", "sentBy"})
    List<PolicyInvite> findByPolicyIdOrderBySentAtDescIdDesc(Long policyId);

    @EntityGraph(attributePaths = {"policy", "sentBy"})
    List<PolicyInvite> findByEmployeeIdOrderBySentAtDescIdDesc(Long employeeId);

    Optional<PolicyInvite> findByIdAndEmployeeId(Long id, Long employeeId);

    Optional<PolicyInvite> findByIdAndPolicyId(Long id, Long policyId);

    boolean existsByPolicyIdAndEmployeeIdAndStatus(Long policyId, Long employeeId, String status);
}
