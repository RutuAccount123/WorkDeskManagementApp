package com.decentdecor.workdesk.repository;

import com.decentdecor.workdesk.entity.Policy;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PolicyRepository extends JpaRepository<Policy, Long> {

    List<Policy> findAllByOrderByIdAsc();

    Optional<Policy> findByJoinToken(String joinToken);
}
