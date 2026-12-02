package com.decentdecor.workdesk.dto.task;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Delete selected tasks in one request. */
public record TaskBatchDeleteRequest(
        @NotEmpty @Size(max = 500) List<@NotNull Long> taskIds) {
}
