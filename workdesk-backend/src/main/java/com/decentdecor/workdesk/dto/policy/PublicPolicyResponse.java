package com.decentdecor.workdesk.dto.policy;

import com.decentdecor.workdesk.entity.json.PolicyCriterion;
import java.util.List;

/** What the share link shows (no sign-in): the policy's name and its eligibility checklist only. */
public record PublicPolicyResponse(String policyName, List<PolicyCriterion> criteria) {
}
