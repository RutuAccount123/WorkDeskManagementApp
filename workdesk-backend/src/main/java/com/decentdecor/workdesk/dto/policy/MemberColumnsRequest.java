package com.decentdecor.workdesk.dto.policy;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * The member list's columns, in order (Name is always there and is not listed).
 * was: the column's old name when it is renamed (its values move with it); null for a new column.
 * A column left out is deleted from the list (the values stay stored and come back if a column of that name is added again).
 */
public record MemberColumnsRequest(
        @NotNull(message = "columns: required") @Size(max = 30, message = "At most 30 columns") List<@NotNull Column> columns) {

    public record Column(String name, String was) {
    }
}
