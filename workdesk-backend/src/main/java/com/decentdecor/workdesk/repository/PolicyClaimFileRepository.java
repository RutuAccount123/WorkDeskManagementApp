package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.PolicyClaimFile;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PolicyClaimFileRepository extends JpaRepository<PolicyClaimFile, Long> {
    Optional<PolicyClaimFile> findByIdAndPolicyId(Long id, Long policyId);
}
