package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.PolicyJoinDocument;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PolicyJoinDocumentRepository extends JpaRepository<PolicyJoinDocument, Long> {

    Optional<PolicyJoinDocument> findByIdAndRequestIdAndRequestPolicyId(Long id, Long requestId, Long policyId);
}
