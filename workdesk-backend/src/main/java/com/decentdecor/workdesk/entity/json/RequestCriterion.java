package com.decentdecor.workdesk.entity.json;

/** An eligibility point as it was when a person sent their request, and whether they confirmed it. */
public record RequestCriterion(String text, boolean needsDocument, boolean confirmed) {
}
