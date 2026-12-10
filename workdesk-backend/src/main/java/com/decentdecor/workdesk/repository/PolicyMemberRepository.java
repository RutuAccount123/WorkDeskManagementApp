package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.PolicyMember;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PolicyMemberRepository extends JpaRepository<PolicyMember, Long> {

    @EntityGraph(attributePaths = "addedBy")
    List<PolicyMember> findByPolicyIdOrderByFullNameAscIdAsc(Long policyId);

    Optional<PolicyMember> findByIdAndPolicyId(Long id, Long policyId);

    long countByPolicyId(Long policyId);

    /** Members with this name, with their policy. key: the name in small letters without spaces ("neha joshi" -> "nehajoshi"). */
    @EntityGraph(attributePaths = "policy")
    @org.springframework.data.jpa.repository.Query("select m from PolicyMember m where lower(replace(m.fullName, ' ', '')) = :key")
    List<PolicyMember> findByNameKey(@org.springframework.data.repository.query.Param("key") String key);
}
